(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.ModernoBilling=api;
})(globalThis,function(){
  'use strict';
  const sandbox='https://chsilowzrtumbcofspwv.supabase.co';
  const states=new Set(['free','trial','paid','owner','pilot']);
  const plans=new Set(['profesional','estudio','agencia']);
  const intervals=new Set(['month','year']);
  const returns={checkout_success:'pending',checkout_cancel:'cancelled',portal:'portal'};

  function isSandbox(value){
    try {const url=new URL(value);return url.href===sandbox+'/';}
    catch {return false;}
  }
  function verifiedUrl(value,hosts,path){
    try{
      const url=new URL(value);
      if(url.protocol==='https:'&&hosts.includes(url.host)&&!url.username&&!url.password&&path.test(url.pathname))return url.href;
    }catch{}
    return null;
  }
  function hostedUrl(kind,value){
    return kind==='portal'
      ? verifiedUrl(value,['billing.stripe.com'],/^\/p\/session\/[\w-]+\/?$/)
      : verifiedUrl(value,['checkout.stripe.com'],/^\/c\/pay\/cs_test_[\w-]+\/?$/);
  }
  const invoiceLink=value=>verifiedUrl(value,['invoice.stripe.com','pay.stripe.com'],/^\/(?:i|invoice)\//);

  function canOfferTeamUpgrade(overview){
    return !!overview&&!overview.loading&&!overview.error&&!overview.review_required&&overview.return_status!=='pending'&&
      (overview.state==='free'||overview.state==='paid')&&overview.entitlements?.collaboration===false;
  }

  function details(result){
    if(!result||typeof result!=='object')return {};
    const data={
      checkout_available:result.checkout_available===true,
      portal_available:result.portal_available===true,
      change_available:result.change_available===true,
    };
    if(Array.isArray(result.invoices))data.invoices=result.invoices.filter(invoice=>invoice&&
      typeof invoice.id==='string'&&Number.isSafeInteger(invoice.total)&&invoice.currency==='eur').map(invoice=>({
        id:invoice.id,number:invoice.number,status:invoice.status,amount:invoice.total,currency:invoice.currency,
        created_at:invoice.created_at,pdf:invoiceLink(invoice.pdf_url),url:invoiceLink(invoice.url),
    }));
    if(result.payment_method&&typeof result.payment_method.last4==='string'&&/^\d{4}$/.test(result.payment_method.last4)){
      const {brand,last4,type}=result.payment_method;
      data.method={brand,last4,type};
    }else if(result.payment_method===null)data.method=null;
    const change=result.scheduled_change;
    if(change&&plans.has(change.plan)&&intervals.has(change.interval)&&Number.isFinite(Date.parse(change.effective_at))){
      data.scheduled_change={plan:change.plan,interval:change.interval,effective_at:change.effective_at};
    }
    return data;
  }

  function create({rpc,invoke,navigate,render,search=()=>'',defer=(call,ms)=>setTimeout(call,ms)}){
    let active=null;
    const current=entry=>active===entry;
    const publish=entry=>{if(current(entry))render();};
    function publishOverview(entry,overview){
      if(!states.has(overview?.state))throw Error('No se pudo consultar la facturación de este estudio.');
      entry.checkoutAllowed=overview.checkout_available===true;
      entry.portalAllowed=overview.portal_available===true;
      entry.view={...overview,checkout_available:false,portal_available:false,change_available:false,
        loading:false,return_status:entry.returnStatus,details_loading:!entry.overviewOnly&&['free','trial','paid'].includes(overview.state)};
      publish(entry);
    }
    async function readDetails(entry,ticket){
      try{
        const {data,error}=await invoke('billing-portal',{studioId:entry.study,action:'details'});
        if(!error&&current(entry)&&entry.read===ticket){
          const verified=details(data);
          Object.assign(entry.view,verified,{
            checkout_available:entry.checkoutAllowed&&!!verified.checkout_available,
            portal_available:entry.portalAllowed&&!!verified.portal_available,
            change_available:entry.view.state==='paid'&&entry.portalAllowed&&!!verified.change_available,
          });
        }
      }catch{}
      if(current(entry)&&entry.read===ticket){entry.view.details_loading=false;publish(entry);}
    }
    async function load(entry,quiet=false){
      const ticket=++entry.read;
      if(!quiet){entry.view={...entry.view,loading:true,error:undefined};publish(entry);}
      try{
        const {data,error}=await rpc('app_billing_overview',{p_estudio:entry.study});
        if(!current(entry)||entry.read!==ticket)return;
        if(error)throw error;
        publishOverview(entry,data);
        if(entry.view.details_loading)await readDetails(entry,ticket);
        if(current(entry)&&entry.read===ticket&&!entry.overviewOnly&&entry.returnStatus==='pending'&&entry.view.state!=='paid'&&entry.polls++<3){
          defer(()=>{if(current(entry)&&entry.read===ticket&&!entry.busy)load(entry,true);},2500);
        }
      }catch{
        if(current(entry)&&entry.read===ticket){
          entry.view={...entry.view,loading:false,error:'No se pudo consultar la facturación de este estudio.'};
          publish(entry);
        }
      }
    }
    function view(study,identity,{overviewOnly=false}={}){
      if(!study||!identity){leave();return undefined;}
      if(active?.study!==study||active?.identity!==identity||active?.overviewOnly!==overviewOnly){
        leave();
        const marker=new URLSearchParams(search()).get('billing');
        const entry={study,identity,overviewOnly,polls:0,read:0,busy:false,returnStatus:Object.hasOwn(returns,marker)?returns[marker]:undefined,view:{loading:true}};
        active=entry;
        Promise.resolve().then(()=>{if(current(entry))load(entry);});
      }
      return active.view;
    }
    function leave(){active=null;}
    function reload(){if(active&&!active.busy)return load(active);}
    async function act(action,study,identity){
      const entry=active;
      if(!entry||entry.overviewOnly||entry.study!==study||entry.identity!==identity||entry.busy||entry.view.loading||entry.view.error){
        throw Error('Vuelve a abrir Plan y repite la acción.');
      }
      const type=action?.type;
      const legal=(type==='start_trial'&&entry.view.state==='free'&&entry.view.trial?.available===true)||
        (type==='portal'&&entry.view.portal_available===true)||
        ((type==='checkout'||type==='change')&&entry.view[type+'_available']===true&&plans.has(action.plan)&&intervals.has(action.interval));
      if(!legal)throw Error('Esta opción no está disponible para el estudio.');
      entry.busy=true;
      const ticket=++entry.read;
      try{
        if(type==='start_trial'){
          const {data,error}=await rpc('app_billing_start_trial',{p_estudio:entry.study});
          if(error)throw Error('No se pudo iniciar la prueba. Comprueba si ya se ha utilizado y vuelve a intentarlo.');
          if(current(entry)){publishOverview(entry,data);if(entry.view.details_loading)await readDetails(entry,ticket);}
          return;
        }
        const name=type==='checkout'?'billing-checkout':'billing-portal';
        const body=type==='portal'?{studioId:entry.study,action:'open'}:{studioId:entry.study,plan:action.plan,interval:action.interval};
        if(type==='change')body.action='change';
        const {data,error}=await invoke(name,body);
        if(error)throw Error(type==='change'?'No se pudo programar el cambio de plan.':'No se pudo abrir la página segura de Stripe.');
        if(!current(entry))return;
        if(type==='change'){
          if(data?.status!=='scheduled')throw Error('No se pudo confirmar el cambio programado.');
          entry.returnStatus='change_scheduled';
          await load(entry,true);
          return {scheduled:true};
        }else{
          const url=hostedUrl(type,data?.url);
          if(!url)throw Error('No se pudo verificar la página segura de Stripe Sandbox.');
          navigate(url);
        }
      }finally{
        entry.busy=false;
        if(current(entry)&&entry.view.details_loading){entry.view.details_loading=false;publish(entry);}
      }
    }

    return {view,leave,reload,act};
  }

  return {isSandbox,hostedUrl,canOfferTeamUpgrade,create};
});
