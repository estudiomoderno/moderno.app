import { findApprovedPrice, requireSandboxPrice } from '../_shared/billing-catalog.mjs';
import { billingConflict, stripeId } from '../_shared/billing-http.mjs';
import { fetchSandboxPrice, verifySandboxTax } from '../_shared/billing-stripe-objects.mjs';

export function activeSubscriptionItem(subscription) {
  const [item] = subscription?.items?.data ?? [];
  if (subscription?.livemode !== false || subscription.status !== 'active' || subscription.cancel_at_period_end ||
    subscription.cancel_at || subscription.pause_collection || subscription.pending_update ||
    subscription.collection_method !== 'charge_automatically' || subscription.automatic_tax?.enabled !== true ||
    subscription.items?.data?.length !== 1 || subscription.items?.has_more || item?.quantity !== 1 ||
    !Number.isSafeInteger(item.current_period_end) || item.current_period_end * 1000 <= Date.now() + 300_000) return null;
  const current = findApprovedPrice(item.price?.id);
  if (!current) return null;
  requireSandboxPrice(item.price, current.plan, current.interval, { requireActive: false });
  return { item, current };
}

export function requireStudioSubscription(subscription, context) {
  if (subscription?.id !== context.stripe_subscription_id || subscription.livemode !== false ||
    stripeId(subscription.customer) !== context.stripe_customer_id) {
    throw new Error('Stripe subscription does not belong to this Sandbox customer');
  }
  return subscription;
}

function verifiedSchedule(schedule, id, context) {
  if (schedule?.id !== id || !id?.startsWith('sub_sched_') || schedule.livemode !== false || schedule.status !== 'active' ||
    stripeId(schedule.customer) !== context.stripe_customer_id || stripeId(schedule.subscription) !== context.stripe_subscription_id) {
    throw billingConflict('schedule_conflict', 'La programación de Stripe no corresponde a esta suscripción activa.');
  }
  return schedule;
}

function changeConflict() {
  return billingConflict('schedule_conflict', 'La suscripción tiene una programación o modificación incompatible.');
}

function matchesCurrentPhase(phase, start, end, price) {
  return phase?.start_date === start && phase.end_date === end && phase.items?.length === 1 &&
    stripeId(phase.items[0].price) === price && phase.items[0].quantity === 1;
}

function matchesTarget(schedule, operation, catalogPrice, effectiveAt) {
  const [current, next] = schedule.phases;
  return schedule.metadata?.billing_change_operation_id === operation.operation_id && schedule.phases.length === 2 &&
    current.end_date === effectiveAt && next.start_date === effectiveAt &&
    next.items?.length === 1 && stripeId(next.items[0].price) === catalogPrice.priceId && next.items[0].quantity === 1 &&
    current.proration_behavior === 'none' && next.proration_behavior === 'none' && next.automatic_tax?.enabled === true &&
    schedule.end_behavior === 'release';
}

export async function schedulePlanChange(dependencies, scope, context, catalogPrice) {
  const { stripe, rpc } = dependencies;
  const subscription = requireStudioSubscription(await stripe.subscriptions.retrieve(context.stripe_subscription_id), context);
  const active = activeSubscriptionItem(subscription);
  if (!active || active.current.priceId === catalogPrice.priceId || subscription.discounts?.length || subscription.default_tax_rates?.length) {
    throw changeConflict();
  }
  const currentScheduleId = stripeId(subscription.schedule);
  const remoteSchedule = currentScheduleId ? await stripe.subscriptionSchedules.retrieve(currentScheduleId) : null;
  if (remoteSchedule) {
    const pending = await rpc('app_billing_change_context', scope);
    const scheduledBy = remoteSchedule.metadata?.billing_change_operation_id;
    if (!pending.pending_operation_id || pending.pending_plan !== catalogPrice.plan || pending.pending_interval !== catalogPrice.interval ||
      (pending.pending_schedule_id && pending.pending_schedule_id !== currentScheduleId) ||
      (scheduledBy && scheduledBy !== pending.pending_operation_id) ||
      (!scheduledBy && Object.keys(remoteSchedule.metadata ?? {}).length)) throw changeConflict();
  }

  await Promise.all([fetchSandboxPrice(stripe, catalogPrice), verifySandboxTax(stripe)]);
  const operation = await rpc('app_billing_change_begin', { ...scope, p_plan: catalogPrice.plan, p_interval: catalogPrice.interval });
  const effectiveAt = active.item.current_period_end;
  if (!operation.operation_id || operation.stripe_subscription_id !== subscription.id ||
    operation.stripe_customer_id !== context.stripe_customer_id || operation.old_plan !== active.current.plan ||
    operation.old_interval !== active.current.interval || operation.plan !== catalogPrice.plan ||
    operation.interval !== catalogPrice.interval || Date.parse(operation.effective_at) !== effectiveAt * 1000) throw changeConflict();

  let schedule;
  if (operation.stripe_schedule_id) {
    if (operation.stripe_schedule_id !== currentScheduleId) throw changeConflict();
    schedule = verifiedSchedule(remoteSchedule, operation.stripe_schedule_id, context);
  } else {
    if (remoteSchedule && (remoteSchedule.metadata?.billing_change_operation_id ||
      remoteSchedule.created * 1000 < Date.parse(operation.created_at) - 1000)) throw changeConflict();
    // Stripe only accepts from_subscription on its own. Replaying this key is the only permitted way
    // to recover an attached but unbound schedule after a lost response. An unrelated schedule is never adopted.
    const result = await stripe.subscriptionSchedules.create({ from_subscription: subscription.id }, {
      idempotencyKey: `moderno-sandbox-schedule-v1:${operation.operation_id}`,
    });
    schedule = verifiedSchedule(result, result.id, context);
    if (currentScheduleId && currentScheduleId !== schedule.id) throw changeConflict();
    if (!await rpc('app_billing_change_schedule', { ...scope, p_operation: operation.operation_id, p_schedule: schedule.id })) {
      throw changeConflict();
    }
  }

  if (!matchesTarget(schedule, operation, catalogPrice, effectiveAt)) {
    const phase = schedule.phases?.[0];
    if (operation.status === 'scheduled' || schedule.metadata?.billing_change_operation_id || schedule.phases?.length !== 1 ||
      !matchesCurrentPhase(phase, schedule.current_phase?.start_date, effectiveAt, active.current.priceId) ||
      phase.discounts?.length || phase.add_invoice_items?.length || phase.default_tax_rates?.length ||
      phase.items[0].discounts?.length || phase.items[0].tax_rates?.length || phase.trial_end) throw changeConflict();
    const defaultPayment = stripeId(phase.default_payment_method);
    const currentPhase = {
      start_date: phase.start_date,
      end_date: effectiveAt,
      items: [{ price: active.current.priceId, quantity: 1 }],
      automatic_tax: { enabled: true },
      proration_behavior: 'none',
      ...(defaultPayment ? { default_payment_method: defaultPayment } : {}),
    };
    const updated = await stripe.subscriptionSchedules.update(schedule.id, {
      end_behavior: 'release',
      proration_behavior: 'none',
      metadata: { billing_change_operation_id: operation.operation_id, estudio_id: scope.p_estudio },
      phases: [currentPhase, {
        start_date: effectiveAt,
        duration: { interval: catalogPrice.interval, interval_count: 1 },
        items: [{ price: catalogPrice.priceId, quantity: 1 }],
        automatic_tax: { enabled: true },
        proration_behavior: 'none',
        billing_cycle_anchor: 'phase_start',
        collection_method: 'charge_automatically',
      }],
    }, { idempotencyKey: `moderno-sandbox-schedule-update-v1:${operation.operation_id}` });
    if (!matchesTarget(verifiedSchedule(updated, schedule.id, context), operation, catalogPrice, effectiveAt)) throw changeConflict();
  }

  if (!await rpc('app_billing_change_finish', {
    ...scope, p_operation: operation.operation_id, p_schedule: schedule.id, p_effective_at: operation.effective_at,
  })) throw changeConflict();
  return { status: 'scheduled', plan: catalogPrice.plan, interval: catalogPrice.interval, effective_at: operation.effective_at };
}
