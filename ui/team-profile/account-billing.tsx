import { useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ArrowLeftIcon, CircleAlertIcon, CreditCardIcon, InfoIcon, ReceiptTextIcon } from 'lucide-react';
import { layouts } from './licensed/account-settings-layouts';
import { SettingsSection } from './licensed/account-billing-section';
import { Alert, AlertDescription } from './vendor/reui/alert';
import { Badge } from './vendor/reui/badge';
import { Button } from './vendor/reui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './vendor/reui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './vendor/reui/dialog';
import { Spinner } from './vendor/reui/spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './vendor/reui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './vendor/reui/tabs';

type PaidPlan = 'profesional' | 'estudio' | 'agencia';
type Plan = 'free' | PaidPlan | 'enterprise';
type Interval = 'month' | 'year';
type Subscription = {
  status: string;
  interval: Interval;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
};
type BillingInvoice = {
  id: string;
  number: string | null;
  status: string | null;
  amount: number;
  currency: string;
  created_at: string;
  url?: string | null;
  pdf?: string | null;
};
type PaymentMethod = { label?: string; type?: string; brand?: string; last4?: string };
type ScheduledChange = { plan: PaidPlan; interval: Interval; effective_at: string };

export type BillingOverview = {
  loading?: boolean;
  error?: string;
  state?: 'free' | 'trial' | 'paid' | 'owner' | 'pilot';
  plan?: Plan | null;
  trial?: { available: boolean; started_at?: string | null; ends_at: string | null; days_remaining?: number };
  subscription?: Subscription | null;
  entitlements?: { seats?: number | null; storage_gb?: number | null; collaboration?: boolean };
  checkout_available?: boolean;
  portal_available?: boolean;
  change_available?: boolean;
  scheduled_change?: ScheduledChange | null;
  review_required?: boolean;
  return_status?: 'pending' | 'cancelled' | 'portal' | 'change_scheduled';
  invoices?: BillingInvoice[];
  method?: PaymentMethod | null;
};

type PlanAction = { type: 'checkout' | 'change'; plan: PaidPlan; interval: Interval };
type ConfirmableAction = PlanAction | { type: 'start_trial' };
export type BillingAction = ConfirmableAction | { type: 'portal' };
export type BillingActionResult = { scheduled?: boolean };
type Panel = 'plans' | ConfirmableAction;

type Props = {
  billing?: BillingOverview;
  openPlans?: boolean;
  canManageBilling?: boolean;
  reloadBilling?: () => void;
  billingAction?: (action: BillingAction) => Promise<void | BillingActionResult>;
  showProfile: () => void;
  container?: HTMLElement;
};

// Display prices from docs/PLANES-COMERCIALES-2026-12-13.md. Checkout takes a plan and interval.
const paidPlans = ['profesional', 'estudio', 'agencia'] as const;
const catalog = {
  free: { label: 'Free', month: 0, year: 0, includes: '1 usuario · 1 GB de almacenamiento' },
  profesional: { label: 'Profesional', month: 19, year: 192, includes: '1 usuario · 10 GB de almacenamiento' },
  estudio: { label: 'Estudio', month: 59, year: 588, includes: '3 usuarios · 60 GB de almacenamiento' },
  agencia: { label: 'Agencia', month: 149, year: 1488, includes: '10 usuarios · 250 GB de almacenamiento' },
  enterprise: { label: 'Enterprise', includes: 'Usuarios y almacenamiento según contrato' },
} as const;
const freeFeatures = [
  'Proyectos ilimitados, tareas, calendario y notas.',
  'Planos, documentos y anotaciones.',
  'Compras, listas, productos y capturador por URL.',
  'Presupuestos y facturas básicas.',
];
const planPrice = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always', maximumFractionDigits: 0, minimumFractionDigits: 0 });
const displayDate = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long' });
const subscriptionStatus: Record<string, string> = {
  active: 'Activa', past_due: 'Pago pendiente', unpaid: 'Impagada', canceled: 'Cancelada',
  incomplete: 'Pago pendiente', incomplete_expired: 'Pago vencido', paused: 'En pausa', trialing: 'En prueba',
};
const invoiceStatus: Record<string, string> = {
  paid: 'Pagada', open: 'Pendiente', draft: 'Borrador', void: 'Anulada', uncollectible: 'Incobrable',
};

function formatDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : displayDate.format(date);
}

function formatInvoiceAmount(amount: number, currency: string) {
  if (!Number.isFinite(amount) || !/^[a-z]{3}$/i.test(currency)) return '—';
  const format = new Intl.NumberFormat('es-ES', { style: 'currency', currency, useGrouping: 'always' });
  return format.format(amount / (10 ** (format.resolvedOptions().maximumFractionDigits ?? 2)));
}

function invoiceLink(value?: string | null) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && ['invoice.stripe.com', 'pay.stripe.com', 'files.stripe.com'].includes(url.hostname)) return url.href;
  } catch {
    return undefined;
  }
}

function SummaryCard({ title, badge, children }: { title: string; badge?: ReactNode; children?: ReactNode }) {
  const { plan } = layouts;
  return (
    <Card className={plan.card}>
      <CardContent className={plan.body}>
        <div className={plan.identity}>
          <span className="grid size-10 shrink-0 place-items-center rounded-lg border bg-muted text-muted-foreground"><CreditCardIcon className="size-5" aria-hidden="true" /></span>
          <div className={plan.copy}>
            <div className="flex flex-wrap items-center gap-2">
              <p className={plan.label}>{title}</p>
              {badge}
            </div>
            {children}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function PlanSummary({ billing }: { billing: BillingOverview }) {
  const description = layouts.plan.description;
  switch (billing.state) {
    case 'owner':
      return <SummaryCard title="Propietario · Acceso completo"><p className={description}>Acceso interno para desarrollo y administración de Moderno.app.</p></SummaryCard>;
    case 'pilot':
      return <SummaryCard title="Piloto"><p className={description}>Tu estudio conserva el acceso actual del programa piloto de Moderno.app.</p></SummaryCard>;
    case 'free': {
      const { seats, storage_gb: storage } = billing.entitlements ?? {};
      return (
        <SummaryCard title="Free · 0 €">
          {(seats != null || storage != null) && <p className={description}>{[
            seats != null ? `${seats} ${seats === 1 ? 'usuario' : 'usuarios'}` : null,
            storage != null ? `${storage} GB de almacenamiento` : null,
          ].filter(Boolean).join(' · ')}</p>}
          <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">
            {freeFeatures.map(feature => <li key={feature}>{feature}</li>)}
          </ul>
        </SummaryCard>
      );
    }
    case 'trial': {
      const end = formatDate(billing.trial?.ends_at);
      const days = billing.trial?.days_remaining;
      return (
        <SummaryCard title="Prueba de Estudio · 14 días" badge={<Badge variant="info-light">Activa</Badge>}>
          {end && <p className={description}>Finaliza el {end}{typeof days === 'number' && days > 0 ? ` · ${days} ${days === 1 ? 'día restante' : 'días restantes'}` : ''}.</p>}
          <p className={description}>Al terminar, tu estudio volverá a Free y conservará sus proyectos y archivos. La prueba es sin tarjeta ni cobro automático.</p>
        </SummaryCard>
      );
    }
    case 'paid': {
      const subscription = billing.subscription;
      const status = subscription && subscriptionStatus[subscription.status];
      const date = formatDate(subscription?.current_period_end);
      return (
        <SummaryCard title={(billing.plan && catalog[billing.plan]?.label) || 'Suscripción de Moderno.app'}
          badge={status && <Badge variant={subscription?.status === 'active' ? 'success-light' : 'outline'}>{status}</Badge>}>
          {subscription && <p className={description}>Facturación {subscription.interval === 'year' ? 'anual' : 'mensual'}.</p>}
          {date && <p className={description}>{subscription?.cancel_at_period_end ? 'Acceso hasta el' : subscription?.status === 'active' ? 'Próxima renovación el' : 'Fin del periodo el'} {date}.</p>}
        </SummaryCard>
      );
    }
    default:
      return <SummaryCard title="Suscripción de Moderno.app"><p className={description}>Los datos del plan de tu estudio todavía no están disponibles.</p></SummaryCard>;
  }
}

function InvoiceHistory({ invoices, hasPortal }: { invoices?: BillingInvoice[]; hasPortal: boolean }) {
  return (
    <SettingsSection title="Facturas de la suscripción">
      {invoices?.length ? (
        <Card className={layouts.invoices.card}>
          <CardContent className={layouts.invoices.body}>
            <div className={layouts.invoices.scroll}>
              <Table>
                <TableHeader><TableRow><TableHead>Factura</TableHead><TableHead>Fecha</TableHead><TableHead>Estado</TableHead><TableHead>Importe</TableHead><TableHead>Documento</TableHead></TableRow></TableHeader>
                <TableBody>{invoices.map(invoice => {
                  const pdf = invoiceLink(invoice.pdf);
                  const url = invoiceLink(invoice.url);
                  return (
                    <TableRow key={invoice.id}>
                      <TableCell>{invoice.number || '—'}</TableCell>
                      <TableCell>{formatDate(invoice.created_at) || '—'}</TableCell>
                      <TableCell>{invoice.status && invoiceStatus[invoice.status] ? <Badge variant={invoice.status === 'paid' ? 'success-light' : 'outline'}>{invoiceStatus[invoice.status]}</Badge> : '—'}</TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">{formatInvoiceAmount(invoice.amount, invoice.currency)}</TableCell>
                      <TableCell>{pdf || url ? <Button variant="outline" size="sm" nativeButton={false} render={<a href={pdf || url} target="_blank" rel="noopener noreferrer" />}>{pdf ? 'Abrir PDF' : 'Ver factura'}</Button> : '—'}</TableCell>
                    </TableRow>
                  );
                })}</TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className={layouts.invoices.card}>
          <CardContent className="flex items-center gap-4 px-5 py-5 sm:px-6">
            <ReceiptTextIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">{invoices ? 'No tienes facturas de la suscripción.' : hasPortal ? 'Consulta el historial y los PDF en el portal de facturación.' : 'El historial de facturas no está disponible en este momento.'}</p>
          </CardContent>
        </Card>
      )}
    </SettingsSection>
  );
}

function plansPrice(plan: Exclude<Plan, 'enterprise'>, interval: Interval) {
  return `${planPrice.format(catalog[plan][interval])} / ${interval === 'month' ? 'mes' : 'año'}`;
}

function PlanOptions({ interval, actionType, currentPlan, currentInterval, choose }: {
  interval: Interval;
  actionType?: PlanAction['type'];
  currentPlan?: Plan | null;
  currentInterval?: Interval;
  choose: (action: PlanAction) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {(['free', ...paidPlans, 'enterprise'] as const).map(plan => {
        const selected = currentPlan === plan && (plan === 'free' || currentInterval === interval);
        const action: PlanAction | undefined = actionType && plan !== 'free' && plan !== 'enterprise' && !selected
          ? { type: actionType, plan, interval } : undefined;
        return (
          <Card key={plan} size="sm" data-billing-plan={plan}>
            <CardHeader>
              <CardTitle>{catalog[plan].label}</CardTitle>
              <CardDescription>{catalog[plan].includes}</CardDescription>
            </CardHeader>
            <CardContent className="grow">
              <p className="font-semibold tabular-nums" data-billing-price>{plan === 'enterprise' ? 'A medida' : plansPrice(plan, interval)}</p>
            </CardContent>
            {(selected || action) && <CardFooter>
              {selected && <Badge variant="outline">Plan actual</Badge>}
              {action && <Button type="button" variant="outline" size="sm" onClick={() => choose(action)}>Elegir {catalog[plan].label}</Button>}
            </CardFooter>}
          </Card>
        );
      })}
    </div>
  );
}

function confirmation(action: ConfirmableAction) {
  if (action.type === 'start_trial') return {
    title: 'Iniciar prueba de Estudio',
    description: 'Dispondrás de 14 días sin tarjeta. Al finalizar, volverás a Free y conservarás tus datos sin cobro automático.',
    label: 'Iniciar prueba',
  };
  const label = catalog[action.plan].label;
  const price = plansPrice(action.plan, action.interval);
  if (action.type === 'change') return {
    title: `Cambiar a ${label}`,
    description: `Nuevo plan por ${price}, sin IVA. El cambio se aplicará al terminar el periodo vigente.`,
    label: 'Confirmar cambio',
  };
  return {
    title: `Contratar ${label}`,
    description: `Plan por ${price}, sin IVA. Podrás revisar el importe con impuestos en Stripe antes de confirmar el pago.`,
    label: 'Continuar a Stripe',
  };
}

export function AccountBilling({ billing, openPlans, canManageBilling, reloadBilling, billingAction, showProfile, container }: Props) {
  const { billing: layout } = layouts;
  const [panel, setPanel] = useState<Panel | null>(openPlans ? 'plans' : null);
  const [interval, setInterval] = useState<Interval>('month');
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState('');
  const [changeScheduled, setChangeScheduled] = useState(false);
  const activeRequest = useRef(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const confirmed = billing && !billing.loading && !billing.error;
  const regularPlan = confirmed && (billing.state === 'free' || billing.state === 'trial' || billing.state === 'paid');
  const canAct = regularPlan && canManageBilling && Boolean(billingAction);
  const canStart = Boolean(canAct && billing.state === 'free' && billing.trial?.available && !billing.review_required);
  const canCheckout = Boolean(canAct && (billing.state === 'free' || billing.state === 'trial') && billing.checkout_available && !billing.review_required);
  const canChange = Boolean(canAct && billing.state === 'paid' && billing.change_available && !billing.review_required);
  const canPortal = Boolean(canAct && billing.portal_available);
  const selectedAction = panel && panel !== 'plans' ? panel : null;
  const confirmedAction = selectedAction && confirmation(selectedAction);
  const isPendingReturn = billing?.return_status === 'pending' && billing.state !== 'paid';
  const scheduledChange = confirmed && billing.state === 'paid' ? billing.scheduled_change : null;
  const scheduledDate = formatDate(scheduledChange?.effective_at);
  const scheduled = confirmed && billing.state === 'paid' && (scheduledDate || changeScheduled || billing.return_status === 'change_scheduled');
  const scheduledMessage = scheduledChange && scheduledDate
    ? `Cambio programado a ${catalog[scheduledChange.plan].label}, con facturación ${scheduledChange.interval === 'year' ? 'anual' : 'mensual'}, el ${scheduledDate}. Tu plan actual se mantiene hasta entonces.`
    : 'Cambio programado. Tu plan actual se mantiene hasta el próximo vencimiento.';
  const returnMessage = scheduled ? scheduledMessage :
    isPendingReturn ? 'Pendiente de confirmación de Stripe.' :
      billing?.return_status === 'cancelled' ? 'La contratación se cerró antes de completar el pago.' : '';
  const hasBillingHistory = regularPlan && (billing.state === 'paid' || canPortal || Boolean(billing.invoices?.length));

  function isAvailable(action: BillingAction) {
    switch (action.type) {
      case 'start_trial': return canStart;
      case 'checkout': return canCheckout;
      case 'change': return canChange;
      case 'portal': return canPortal;
    }
  }

  function openPanel(event: MouseEvent<HTMLButtonElement>, next: Panel) {
    trigger.current = event.currentTarget;
    setFailure('');
    setPanel(next);
  }

  async function run(action: BillingAction) {
    if (!billingAction || activeRequest.current || !isAvailable(action)) return;
    activeRequest.current = true;
    setPending(true);
    setFailure('');
    try {
      const result = await billingAction(action);
      if (action.type === 'change' && result?.scheduled === true) setChangeScheduled(true);
      setPanel(null);
    } catch (error) {
      setFailure(error instanceof Error && error.message ? error.message : 'No se pudo completar la operación de facturación. Vuelve a intentarlo.');
    } finally {
      activeRequest.current = false;
      setPending(false);
    }
  }

  return (
    <section className={layout.page.replace(' max-w-3xl', '')} data-billing-state={confirmed ? billing.state : undefined}>
      <div className={`${layout.header} justify-end`}>
        <Button type="button" variant="outline" className={layout.back} onClick={showProfile}><ArrowLeftIcon aria-hidden="true" /> Volver al perfil</Button>
      </div>
      {returnMessage && <Alert role="status"><InfoIcon aria-hidden="true" /><AlertDescription>{returnMessage}{isPendingReturn && reloadBilling &&
        <Button type="button" size="sm" variant="ghost" className="ml-2" disabled={billing?.loading} onClick={reloadBilling}>Comprobar estado</Button>}</AlertDescription></Alert>}
      {billing?.error ? (
        <Alert variant="destructive"><CircleAlertIcon aria-hidden="true" /><AlertDescription>{billing.error}{reloadBilling &&
          <Button type="button" size="sm" variant="outline" className="ml-2" onClick={reloadBilling}>Reintentar</Button>}</AlertDescription></Alert>
      ) : billing?.loading ? <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status"><Spinner aria-hidden="true" /> Cargando facturación</p> : (
        <>
          <SettingsSection title="Tu suscripción">
            <PlanSummary billing={billing ?? {}} />
            {billing?.review_required && regularPlan && <Alert role="status"><InfoIcon aria-hidden="true" /><AlertDescription>El estado de la suscripción está en revisión.</AlertDescription></Alert>}
            {regularPlan && canManageBilling && <div className="flex flex-wrap items-center gap-2">
              {canStart && <Button type="button" disabled={pending} onClick={event => openPanel(event, { type: 'start_trial' })}>Probar Estudio 14 días</Button>}
              <Button type="button" variant="outline" disabled={pending} onClick={event => {
                setInterval(billing.subscription?.interval ?? 'month');
                openPanel(event, 'plans');
              }}>Ver planes</Button>
              {canPortal && <Button type="button" variant="outline" disabled={pending} onClick={() => void run({ type: 'portal' })}>Gestionar suscripción</Button>}
            </div>}
            {!panel && failure && <Alert variant="destructive"><CircleAlertIcon aria-hidden="true" /><AlertDescription>{failure}</AlertDescription></Alert>}
          </SettingsSection>
          {hasBillingHistory && <InvoiceHistory invoices={billing.invoices} hasPortal={canPortal} />}
          {hasBillingHistory && (billing.method !== undefined || canPortal) && (
            <SettingsSection title="Método de pago">
              <Card className={layouts.plan.card}>
                <CardContent className={layouts.plan.body}>
                  <p className={layouts.plan.description}>{billing.method?.label ||
                    [billing.method?.brand, billing.method?.last4 ? `•••• ${billing.method.last4}` : null].filter(Boolean).join(' ') ||
                    (canPortal ? 'Consulta y actualiza tu método de pago en el portal de facturación.' : 'Método de pago no disponible.')}</p>
                </CardContent>
              </Card>
            </SettingsSection>
          )}
        </>
      )}
      <Dialog open={panel !== null && Boolean(regularPlan)} onOpenChange={(open, details) => {
        if (open) return;
        if (pending) details.cancel();
        else { setPanel(null); setFailure(''); }
      }}>
        <DialogContent container={container} showCloseButton={!pending} finalFocus={() => trigger.current}
          data-billing-panel={panel === 'plans' ? panel : panel?.type}
          className={panel === 'plans' ? 'max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl' : ''}>
          <DialogHeader>
            <DialogTitle>{confirmedAction?.title ?? 'Planes de Moderno.app'}</DialogTitle>
            <DialogDescription>{confirmedAction?.description ?? 'Precios sin IVA por estudio.'}</DialogDescription>
          </DialogHeader>
          {selectedAction ? (
            <>
              {failure && <Alert variant="destructive"><CircleAlertIcon aria-hidden="true" /><AlertDescription>{failure}</AlertDescription></Alert>}
              <DialogFooter>
                <Button type="button" variant="outline" disabled={pending} onClick={() => { setFailure(''); setPanel(selectedAction.type === 'start_trial' ? null : 'plans'); }}>Cancelar</Button>
                <Button type="button" disabled={pending || !isAvailable(selectedAction)} onClick={() => void run(selectedAction)}>
                  {pending && <Spinner aria-hidden="true" />} {confirmedAction?.label}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <Tabs value={interval} onValueChange={value => { if (value === 'month' || value === 'year') setInterval(value); }}>
              <TabsList aria-label="Periodicidad"><TabsTrigger value="month">Mensual</TabsTrigger><TabsTrigger value="year">Anual</TabsTrigger></TabsList>
              {(['month', 'year'] as const).map(period => <TabsContent value={period} key={period}>
                <PlanOptions interval={period} currentPlan={billing?.plan} currentInterval={billing?.subscription?.interval}
                  actionType={canCheckout ? 'checkout' : canChange ? 'change' : undefined} choose={setPanel} />
              </TabsContent>)}
            </Tabs>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
