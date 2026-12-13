import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../app/agenda-grid.js', import.meta.url), 'utf8');

function fixture(clients){
  let agenda;
  const opened=[];
  const slot={append(element){element.parentElement=this;}};
  const state={view:'agenda',clients,projects:[],sessionUser:{id:'fixture'},agendaTab:'Todos',agQ:''};
  const window={
    open:(...args)=>opened.push(args),
    ModernoProfileComponent:{mountAgenda:()=>({update:props=>{agenda=props;},unmount(){}})},
  };
  const context={window,state,queueMicrotask,ModernoProfileComponent:window.ModernoProfileComponent,
    document:{querySelector:()=>slot,createElement:()=>({})},
    agendaContactList:()=>({tabs:['Todos'],tab:'Todos',shown:clients.map((row,__i)=>({...row,__i})),total:clients.length}),
    byBrand:contacts=>contacts.filter(row=>row.brand==='fixture'),
    BRAND:{},wsOrder:['fixture'],ESTUDIO_ID:'test-study',_accessRole:'admin',_accessLoading:false,
    canView:()=>true,localStorage:{getItem:()=>null},render(){},
  };
  vm.runInNewContext(source,context);
  return {agenda,opened,state};
}

test('Agenda opens only an explicit WhatsApp action, sharing just the normalized international number',()=>{
  const contacts=[
    {name:'España',phone:'(612) 000-111',country:'España'},
    {name:'Prefijo internacional',phone:'(+44) 20 7946 0958',country:'España'},
    {name:'Prefijo 00',phone:'00351 210.000.001',country:'Portugal'},
    {name:'España con prefijo sin signo',phone:'34 612 000 111',country:'España'},
  ].map(row=>({...row,brand:'fixture'}));
  const before=JSON.stringify(contacts);
  const {agenda,opened}=fixture(contacts);
  assert.equal(opened.length,0);
  agenda.rows.forEach(row=>{
    assert.equal(row.canWhatsApp,true);
    agenda.onAction('whatsapp',row.id);
  });
  assert.deepEqual(opened,[
    ['https://wa.me/34612000111','_blank','noopener,noreferrer'],
    ['https://wa.me/442079460958','_blank','noopener,noreferrer'],
    ['https://wa.me/351210000001','_blank','noopener,noreferrer'],
    ['https://wa.me/34612000111','_blank','noopener,noreferrer'],
  ]);
  assert.equal(JSON.stringify(contacts),before);
});

test('Agenda declines ambiguous, incomplete and hidden telephone records',()=>{
  const contacts=[
    {phone:'600000000',country:'Francia'},
    {phone:'600000000',country:''},
    {phone:'+34 12',country:'España'},
    {phone:'+44 (0)20 7946 0958',country:'Reino Unido'},
    {phone:'+34 612 000 111 / 622 000 111',country:'España'},
    {phone:'+34 612 000 111 ext. 2',country:'España'},
    {phone:'https://example.invalid/+34612000111',country:'España'},
    {phone:'+34\n612000111',country:'España'},
  ].map(row=>({...row,brand:'fixture'}));
  contacts.push({phone:'+34612000111',country:'España',brand:'other'});
  const {agenda,opened,state}=fixture(contacts);
  for(const row of agenda.rows.slice(0,-1)){
    assert.equal(row.canWhatsApp,false);
    agenda.onAction('whatsapp',row.id);
  }
  const last=agenda.rows.at(-1);
  agenda.onAction('whatsapp',last.id);
  contacts.at(-1).brand='fixture';
  state.view='proyectos';
  agenda.onAction('whatsapp',last.id);
  assert.equal(opened.length,0);
});
