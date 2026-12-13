import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const Billing = createRequire(import.meta.url)('../app/billing-ui.js');
const free = {state:'free',plan:'free',trial:{available:true},checkout_available:true,portal_available:false};
const checkout = 'https://checkout.stripe.com/c/pay/cs_test_fixture_abc#frag';
const settled = () => new Promise(resolve => setImmediate(resolve));

function fixture(initial=free, marker='') {
  const rpcCalls=[], edgeCalls=[], navigations=[], timers=[];
  let state=initial, edgeAvailable=true;
  const model=Billing.create({
    rpc:async (name,args)=>{
      rpcCalls.push({name,args});
      if(name==='app_billing_start_trial')state={...state,state:'trial',plan:'estudio',trial:{available:false,days_remaining:14}};
      return {data:state};
    },
    invoke:async (name,body)=>{
      edgeCalls.push({name,body});
      if(!edgeAvailable)return {error:{code:'unavailable'}};
      if(name==='billing-checkout')return {data:{url:checkout}};
      if(body.action==='details')return {data:{checkout_available:true,portal_available:true,change_available:true}};
      return {data:{url:'https://billing.stripe.com/p/session/test_fixture_abc'}};
    },
    navigate:url=>navigations.push(url),
    render(){}, search:()=>marker, defer:call=>timers.push(call),
  });
  return {model,rpcCalls,edgeCalls,navigations,timers,disableEdge(){edgeAvailable=false;},setState(value){state=value;}};
}

test('only the exact Supabase test project enables the browser bridge',()=>{
  assert.equal(Billing.isSandbox('https://chsilowzrtumbcofspwv.supabase.co'),true);
  for(const origin of ['https://auth.moderno.app','http://chsilowzrtumbcofspwv.supabase.co','https://chsilowzrtumbcofspwv.supabase.co/test','https://chsilowzrtumbcofspwv.supabase.co.example.invalid']){
    assert.equal(Billing.isSandbox(origin),false);
  }
});

test('the first open reads a Free account and neither opens nor creates a Checkout',async()=>{
  const {model,rpcCalls,edgeCalls,navigations}=fixture();
  assert.equal(model.view('study-a','admin-a').loading,true);
  await settled();
  assert.equal(model.view('study-a','admin-a').plan,'free');
  assert.deepEqual(rpcCalls,[{name:'app_billing_overview',args:{p_estudio:'study-a'}}]);
  assert.deepEqual(edgeCalls,[{name:'billing-portal',body:{studioId:'study-a',action:'details'}}]);
  assert.deepEqual(navigations,[]);
});

test('Team waits for an explicit collaboration entitlement and reads only the overview', async()=>{
  const individual={...free,entitlements:{collaboration:false}};
  assert.equal(Billing.canOfferTeamUpgrade(individual),true);
  assert.equal(Billing.canOfferTeamUpgrade({...individual,state:'paid',plan:'profesional'}),true);
  for(const overview of [undefined,free,{...individual,loading:true},{...individual,error:'Timeout'},
    {...individual,review_required:true},{...individual,return_status:'pending'},
    {...individual,state:'pilot'},{...individual,state:'owner'},{...individual,state:'trial'},
    {...individual,state:'paid',plan:'estudio',entitlements:{collaboration:true}}]){
    assert.equal(Billing.canOfferTeamUpgrade(overview),false);
  }
  const {model,rpcCalls,edgeCalls,navigations}=fixture(individual);
  const team={overviewOnly:true};
  assert.equal(model.view('study-a','admin-a',team).loading,true);
  await settled();
  assert.equal(Billing.canOfferTeamUpgrade(model.view('study-a','admin-a',team)),true);
  await assert.rejects(model.act({type:'start_trial'},'study-a','admin-a'));
  assert.deepEqual(rpcCalls,[{name:'app_billing_overview',args:{p_estudio:'study-a'}}]);
  assert.deepEqual(edgeCalls,[]);
  assert.deepEqual(navigations,[]);
  assert.equal(model.view('study-a','admin-a').loading,true);
  await settled();
  assert.deepEqual(edgeCalls,[{name:'billing-portal',body:{studioId:'study-a',action:'details'}}]);
});

test('trial starts in Supabase even with the sandbox unavailable and never opens Checkout',async()=>{
  const {model,rpcCalls,edgeCalls,navigations,disableEdge}=fixture();
  disableEdge();
  model.view('study-a','admin-a');
  await settled();
  await model.act({type:'start_trial'},'study-a','admin-a');
  assert.equal(model.view('study-a','admin-a').state,'trial');
  assert.equal(model.view('study-a','admin-a').trial.days_remaining,14);
  await assert.rejects(model.act({type:'start_trial'},'study-a','admin-a'),/no está disponible/);
  assert.equal(rpcCalls.filter(x=>x.name==='app_billing_start_trial').length,1);
  assert.ok(edgeCalls.every(x=>x.body.action==='details'));
  assert.deepEqual(navigations,[]);
});

test('ownership and pilot state come from the server with no commercial actions',async()=>{
  for(const state of ['owner','pilot']){
    const {model,edgeCalls}=fixture({...free,state,plan:null});
    model.view('study-a','admin-a');
    await settled();
    assert.equal(model.view('study-a','admin-a').state,state);
    assert.deepEqual(edgeCalls,[]);
    await assert.rejects(model.act({type:'checkout',plan:'estudio',interval:'month'},'study-a','admin-a'));
    await assert.rejects(model.act({type:'start_trial'},'study-a','admin-a'));
  }
});

test('only a valid confirmed plan action can navigate to a hosted test Checkout',async()=>{
  const {model,edgeCalls,navigations}=fixture();
  model.view('study-a','admin-a');
  await settled();
  await assert.rejects(model.act({type:'checkout',plan:'enterprise',interval:'year'},'study-a','admin-a'));
  await assert.rejects(model.act({type:'checkout',plan:'profesional',interval:'month'},'study-other','admin-a'));
  await model.act({type:'checkout',plan:'profesional',interval:'month'},'study-a','admin-a');
  assert.deepEqual(edgeCalls.at(-1),{name:'billing-checkout',body:{studioId:'study-a',plan:'profesional',interval:'month'}});
  assert.deepEqual(navigations,[checkout]);
  assert.equal(model.view('study-a','admin-a').plan,'free');
  assert.equal(Billing.hostedUrl('checkout',checkout.replace('cs_test_','cs_live_')),null);
  assert.equal(Billing.hostedUrl('checkout',checkout.replace('checkout.stripe.com','checkout.stripe.com.example.invalid')),null);
});

test('a checkout return is only a pending hint until the server confirms the paid plan',async()=>{
  const {model,timers,setState}=fixture(free,'?billing=checkout_success');
  model.view('study-a','admin-a');
  await settled();
  assert.equal(model.view('study-a','admin-a').return_status,'pending');
  assert.equal(model.view('study-a','admin-a').state,'free');
  setState({...free,state:'paid',plan:'profesional',checkout_available:false,portal_available:true});
  timers.shift()();
  await settled();
  assert.equal(model.view('study-a','admin-a').plan,'profesional');
  assert.equal(model.view('study-a','admin-a').checkout_available,false);
  assert.equal(model.view('study-a','admin-a').portal_available,true);
});

test('responses for another study are discarded on session changes',async()=>{
  let resolveFirst;
  const model=Billing.create({
    rpc:(name,{p_estudio})=>p_estudio==='study-a'?new Promise(resolve=>{resolveFirst=resolve;}):Promise.resolve({data:free}),
    invoke:async()=>({data:{}}),navigate(){},render(){},
  });
  model.view('study-a','admin-a');
  await settled();
  model.view('study-b','admin-b');
  await settled();
  resolveFirst({data:{...free,state:'owner',plan:null}});
  await settled();
  assert.equal(model.view('study-b','admin-b').state,'free');
});
