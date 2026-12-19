import {BarChart,Bar,CartesianGrid,XAxis,YAxis} from 'recharts'
import {ChartContainer,ChartTooltip,ChartTooltipContent} from '../ui/team-profile/finance-summary/chart'
// ReUI c-chart-2, using the same Bar, axes and chart components as the finance summary.
function Revenue({months,go}){
 const config={paid:{label:'Cobros',color:'var(--moderno-action)'}}
 const tickLabel=x=>new Date(x+'-01T12:00Z').toLocaleString('es',{month:'short'})
 return <ChartContainer className="h-56 w-full min-w-0" config={config}>
 <BarChart accessibilityLayer data={months} margin={{top:10,right:12,bottom:4,left:4}} barGap={4}>
 <CartesianGrid vertical={false}/>
 <XAxis dataKey="month" tickFormatter={tickLabel} tickLine={false} axisLine={false} tickMargin={10} minTickGap={14}/>
 <YAxis width="auto" tickFormatter={value=>new Intl.NumberFormat('es-ES',{notation:'compact'}).format(value)} tickLine={false} axisLine={false} tickMargin={8} tickCount={5}/>
 <ChartTooltip cursor={false} content={<ChartTooltipContent labelFormatter={tickLabel} formatter={value=>euros(value)}/>}/>
 <Bar dataKey="paid" fill="var(--color-paid)" radius={4} maxBarSize={24} cursor="pointer" onClick={()=>go('invoices')} isAnimationActive={false}/>
 </BarChart></ChartContainer>
}
import React,{useEffect,useLayoutEffect,useRef,useState,useMemo,useCallback} from 'react'
import {createRoot} from 'react-dom/client'
import {createPortal} from 'react-dom'
import {Button} from 'reui/button'
import {Input} from 'reui/input'
import {Textarea} from 'reui/textarea'
import {Label} from 'reui/label'
import {Badge} from 'reui/badge'
import {Progress} from 'reui/progress'
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from 'reui/card'
import {Select,SelectTrigger,SelectValue,SelectItem,SelectContent} from 'reui/select'
import {Dialog,DialogContent,DialogTitle,DialogDescription,DialogHeader,DialogFooter} from 'reui/dialog'
import {Table,TableBody,TableHead,TableHeader,TableRow,TableCell} from 'reui/table'
import {CalendarDaysIcon,ChevronLeftIcon,ChevronRightIcon,ArrowUpRightIcon,PlusIcon,RefreshCwIcon,SearchIcon,SunIcon,MoonIcon,LogOutIcon,BellIcon,ArchiveIcon,DownloadIcon,CheckIcon,ArrowLeftIcon,Building2Icon,ShieldCheckIcon,UsersRoundIcon,CreditCardIcon,LifeBuoyIcon,ClockIcon,MessagesSquareIcon} from 'lucide-react'
import {defs,roles,groups,can,fieldsFor,validate,measures} from './model.mjs'

const endpoint='https://chsilowzrtumbcofspwv.supabase.co/functions/v1/moderno-admin'
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'})
const when=(t)=>new Date(t).toLocaleString('es-ES',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Madrid'})
const euros=(n)=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n)
const day=(v)=>v?String(v).split('-').reverse().join('/'):'—'
const action={open:'Inicio de sesión',close:'Cierre de sesión',create:'Alta',edit:'Modificación',comment:'Comentario',archive:'Archivado',restore:'Recuperación'}
const notices={clients:'Las altas y bajas afectan únicamente al registro interno de pruebas.',users:'Los cambios de acceso se registran en pruebas. No modifican contraseñas ni cuentas de producción.',plans:'Control de renovaciones y planes sin cargos automáticos.',invoices:'Contabilidad de pruebas. Los cambios manuales no cobran ni devuelven dinero.',academy:'Prepara y revisa guías. El enlace abre GitBook para su publicación.',news:'Los avisos internos aprobados aparecen en Inicio. Correo y aplicación se gestionan como borradores sin envío.',integrations:'Seguimiento de conexiones. No guardes claves ni contraseñas aquí.',system:'Estado de la API de pruebas y revisiones manuales de infraestructura.',team:'Solo los correos autorizados y verificados con doble factor pueden entrar. Para dar de baja, selecciona Suspendido.',bugs:'Vincula el ticket y el enlace de seguimiento del Taller.',ai:'Seguimiento de consumo registrado y alertas internas. No modifica las cuotas del producto.',security:'Últimos 500 eventos de los empleados. El registro es de solo lectura.'}
let session:any=null,renewing
const setSession=(x)=>{session=x?{...x,until:Date.now()+1000*x.expires}:null}
async function request(op,args={}){
 if(session&&session.until<Date.now()+60000&&!['renew','login','logout','register'].includes(op)){
  const prev=session
  if(!renewing)renewing=request('renew',{refresh:prev.refresh}).then(x=>{if(session===prev)setSession(x)}).finally(()=>{renewing=null})
  await renewing
 }
 const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.access}:{})},body:JSON.stringify({op,args}),cache:'no-store',signal:AbortSignal.timeout(25000)})
 const v=await res.json()
 if(!res.ok)throw Object.assign(Error(v.error||'Conexión no disponible'),{status:res.status})
 return v
}
const tone=s=>['Activa','Activo','Operativo','Cobrada','Ganado','Resuelto','Completada','Resuelta','Realizado','Aprobada','Validada'].includes(s)?'success-light':['Impagada','Suspendido','Urgente','Alta','Degradado','Interrumpido','Incidencia','Limitado','Aviso'].includes(s)?'warning-light':['En curso','En desarrollo','Prueba','Programado'].includes(s)?'primary-light':'secondary'
function Pill({value}){return <Badge variant={tone(value)}>{value}</Badge>}
function Section({title,description='',children,extra=null}){
 return <Card className="min-w-0"><CardHeader className="flex items-center justify-between gap-2"><div className="grid gap-1"><CardTitle>{title}</CardTitle>{description&&<CardDescription>{description}</CardDescription>}</div>{extra}</CardHeader><CardContent>{children}</CardContent></Card>
}
function Choice({label,items,value,onChange,none='',id=undefined}){
 const options=items.map(x=>typeof x==='string'?{id:x,title:x}:x)
 if(none)options.unshift({id:'-',title:none})
 return <Select value={value||'-'} onValueChange={v=>onChange(v==='-'?'':v)} items={options.map(o=>({value:o.id,label:o.title}))}>
  <SelectTrigger aria-label={label} id={id} className="w-full min-w-0"><SelectValue placeholder="Seleccionar"/></SelectTrigger>
  <SelectContent alignItemWithTrigger={false}>{options.map(o=><SelectItem key={o.id} value={o.id}>{o.title}</SelectItem>)}</SelectContent></Select>
}
// Los enlaces de Auth vuelven al formulario. No se crea una sesión de equipo a partir de la URL.
function consumeEmailReturn(){
 const hash=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search)
 const has=(key:string)=>hash.has(key)||query.has(key)
 if(!['access_token','refresh_token','error','error_code','error_description','code','token_hash'].some(has))return ''
 const failed=has('error')||has('error_code')||has('error_description')
 history.replaceState(null,'',location.pathname)
 return failed?'expired':'returned'
}

function AuthenticatorSetup({factor}){
 const [manual,showManual]=useState(false),[broken,failed]=useState(false),[copied,say]=useState('')
 const source=typeof factor.qr==='string'?factor.qr.trim():''
 // Usar solo una imagen local. No insertar el SVG en el DOM como marcado.
 const svg=source.match(/<svg[\s>][\s\S]*<\/svg>$/i)
 const qr=svg?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg[0]):
  /^data:image\/svg\+xml(?:;charset=utf-8)?(?:;base64)?,/i.test(source)?source:''
 const available=qr&&!broken
 const visible=!available||manual
 async function copy(){
  try{await navigator.clipboard.writeText(factor.secret);say('Clave copiada')}
  catch{say('Selecciona la clave para copiarla manualmente.')}
 }
 return <div className="grid gap-3 text-sm">
  {available&&<div className="grid justify-items-center gap-2">
   <p>En Google Authenticator, pulsa <strong>+</strong> y elige <strong>Escanear un código QR</strong>.</p>
   <img alt="QR para vincular el autenticador" width="184" height="184" className="rounded-lg border bg-white p-2" src={qr} onError={()=>failed(true)}/>
   <Button type="button" variant="ghost" size="sm" aria-expanded={visible} aria-controls={visible?'manual-key':undefined} onClick={()=>showManual(!manual)}>
    {manual?'Ocultar clave':'Configurar sin escanear'}
   </Button>
  </div>}
  {visible&&<div id="manual-key" className="grid min-w-0 gap-2 rounded-lg border p-3">
   <p>En tu autenticador, añade una cuenta llamada <strong>Moderno Admin</strong>. Elige introducir una clave y selecciona la opción basada en el tiempo.</p>
   <code className="select-all break-all rounded-md bg-muted p-2 text-sm">{factor.secret}</code>
   <Button variant="outline" type="button" size="sm" onClick={copy}>Copiar clave</Button>
   {copied&&<p role="status" className="text-xs">{copied}</p>}
  </div>}
  <p className="text-xs text-muted-foreground">No compartas el QR ni la clave. Introduce abajo las seis cifras que muestra tu aplicación.</p>
 </div>
}

function Access({onEnter,reason,fromEmail}){
 const [step,setStep]=useState('login'),[factor,setFactor]=useState(null),[error,setErr]=useState(reason||(
  fromEmail==='expired'?'El enlace ha caducado o ya se ha usado. Si ya confirmaste tu correo, inicia sesión.':'')),
  [busy,setBusy]=useState(false),[info,setInfo]=useState(fromEmail==='returned'?'Has vuelto del correo de confirmación. Inicia sesión para continuar.':'')
 const [email,saveEmail]=useState(''),[code,setCode]=useState('')
 const register=step==='register',verify=step==='verify',enroll=verify&&!!factor?.secret
 const title=verify?(enroll?'Vincula tu autenticador':'Verificación en dos pasos'):register?'Activa tu cuenta':'Centro de control'
 const description=verify?(enroll?'Solo tendrás que hacerlo la primera vez.':'Abre tu aplicación de autenticación y busca Moderno Admin. El código cambia cada pocos segundos.'):
  register?'Usa el correo que tu equipo ha autorizado y crea una contraseña.':'Acceso exclusivo para el equipo de Moderno.app.'
 function changeStep(){
  if(verify&&session)request('logout').catch(()=>{})
  setSession(null);setFactor(null);setCode('');setErr('');setInfo('');setStep(step==='login'?'register':'login')
 }
 async function submit(e){
  e.preventDefault();if(busy)return
  const args=Object.fromEntries(new FormData(e.currentTarget))
  setBusy(true);setErr('');setInfo('')
  try{
   if(register){
    await request('register',args)
    saveEmail(String(args.email).trim());setStep('login')
    setInfo('Si el equipo ha autorizado tu correo, recibirás un mensaje de Supabase Auth. Pulsa «Confirm email address» y vuelve aquí para iniciar sesión. Revisa también el correo no deseado.')
   }else if(!verify){
    setSession(await request('login',args))
    try{setFactor(await request('factor'));setStep('verify')}
    catch(err){request('logout').catch(()=>{});setSession(null);throw err}
   }else{
    setSession(await request('verify',{id:factor.id,code:args.code}))
    onEnter(await request('open'))
   }
  }catch(err){
   if(verify){setCode('');document.getElementById('code')?.focus()}
   setErr(err.status?err.message:'No se pudo conectar con Moderno Prueba. Inténtalo de nuevo.')
  }finally{setBusy(false)}
 }
 return <main className="grid min-h-dvh place-items-center bg-muted p-4 sm:p-6">
 <div className="grid w-full min-w-0 max-w-sm gap-5">
 <div className="flex items-center justify-center gap-2"><img width="34" height="34" src="./moderno_app_simbolo_negro.svg" alt=""/><span className="text-xl font-semibold tracking-tight">Moderno.app</span></div>
 <Section title={title} description={description}>
 <form key={step} onSubmit={submit} className="grid min-w-0 gap-4">
 {info&&<div role="status" className="rounded-lg bg-muted p-3 text-sm">{info}</div>}
 {verify?<>{enroll&&<AuthenticatorSetup factor={factor}/>}
 <div className="grid min-w-0 gap-2">
  <Label htmlFor="code">Código de seis cifras</Label>
  <Input id="code" name="code" autoFocus={!enroll} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required
   placeholder="000 000" className="text-center font-mono text-lg tracking-[0.3em] tabular-nums"
   value={code} onChange={event=>setCode(event.target.value.replace(/\s/g,'').replace(/[^0-9]/g,'').slice(0,6))}/>
 </div></>:<>
 <div className="grid gap-2"><Label htmlFor="email">Correo de trabajo</Label><Input required id="email" name="email" type="email" defaultValue={email} autoComplete="username" placeholder="nombre@empresa.es"/></div>
 <div className="grid gap-2"><Label htmlFor="password">Contraseña {register?' · mínimo 12 caracteres':''}</Label><Input id="password" name="password" type="password" autoComplete={register?'new-password':'current-password'} minLength={register?12:1} maxLength={256} required/></div></>}
 {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
 <Button disabled={busy||(verify&&code.length!==6)} type="submit">{busy?'Comprobando…':verify?'Verificar y entrar':register?'Solicitar activación':'Iniciar sesión'}</Button>
 <Button variant="ghost" type="button" disabled={busy} onClick={changeStep}>{step==='login'?'Primer acceso':'Volver a iniciar sesión'}</Button>
 </form></Section>
 <div className="flex justify-center gap-2 items-center text-xs text-muted-foreground"><ShieldCheckIcon className="size-4"/>Moderno Prueba · Entorno aislado</div></div></main>
}
const mapped={home:'home',tasks:'workspace',calendar:'calendario',chat:'mail',team:'settings:equipo',system:'integraciones',stats:'informes',security:'settings:cuenta',settings:'settings:preferencias'}
function Shell({db,page,go,leave,children,tools}){
 const [host,setHost]=useState(null),root=useRef(null),api=useRef(null)
 const mount=useCallback(node=>{const el=document.createElement('main');el.className='main style-nova';node.append(el);setHost(el);return ()=>el.remove()},[])
 useLayoutEffect(()=>{
  const keys=Object.keys(defs).filter(k=>can(db.me.role,k))
  const route=k=>({view:mapped[k]||k,label:defs[k].label,current:k===page})
  const list=n=>keys.filter(k=>defs[k].g===n&&k!=='home')
  const workspace={title:defs[page].label,home:route('home'),settings:null,workspaceRoutes:list(0).filter(k=>k!=='chat').map(route),officeRoutes:[...list(2),'chat'].map(route),resources:list(3).map(route),recent:list(1).map(k=>({id:k,title:defs[k].label})),projectId:defs[page].g===1?page:'',projectSearch:null,listProjects:null,openProject:go,navigate:v=>go(keys.find(k=>(mapped[k]||k)===v)),mountContent:mount,account:{name:db.me.title,email:db.me.email,initials:db.me.title.slice(0,2).toUpperCase(),avatar:'',study:'Moderno.app',studyInitials:'M'},commands:[{id:'cuenta',label:db.me.role,run:()=>go('home')},{id:'logout',label:'Cerrar sesión',run:leave}]}
  if(!api.current)api.current=window.ModernoReuiShell.mount(root.current,workspace,()=>leave('No se pudo abrir la navegación.'))
  else api.current.update(workspace)
 },[db,page])
 useEffect(()=>()=>{const a=api.current;queueMicrotask(()=>a?.unmount())},[])
 useEffect(()=>{host?.scrollTo(0,0)},[page,host])
 const top=root.current?.querySelector('[data-reui-project-actions]')
 return <><div ref={root} id="shell" className="reui-shell-ui style-nova"/>{host&&createPortal(children,host)}{top&&createPortal(tools,top)}</>
}

function dashboardRules(rows){
 const setting=(text,d)=>rows.find(r=>r.kind==='settings'&&!r.archived&&r.status==='Activa'&&r.category.startsWith(text))?.value||d
 const limit=new Date(today());limit.setUTCDate(limit.getUTCDate()+setting('Días',7))
 return rows.filter(r=>!r.archived&&(
   r.kind==='tasks'&&r.status!=='Completada'&&r.date<=today()||
   r.kind==='invoices'&&(r.status==='Impagada'||r.status==='Pendiente'&&r.due<today())||
   r.kind==='support'&&r.status!=='Resuelto'&&(r.priority==='Urgente'||Date.now()-Date.parse(r.created)>setting('Horas',24)*3600000)||
   r.kind==='ai'&&r.credits>=r.limit*setting('Umbral',80)/100||
   r.kind==='plans'&&r.status!=='Cancelada'&&r.date<=limit.toISOString().slice(0,10)||
   r.kind==='bugs'&&r.priority==='Urgente'&&r.status!=='Resuelta'||
   r.kind==='news'&&r.category==='Aviso interno'&&r.status==='Aprobada'&&r.date<=today()
 ))
}
function Empty({children}){return <div className="p-5 text-center text-sm text-muted-foreground">{children}</div>}
function Links({items,open,empty='No hay registros pendientes.'}){
 return items.length?<div className="divide-y">{items.map(r=><div key={r.id} className="flex items-center justify-between gap-2 py-2"><div className="min-w-0"><Button variant="link" className="max-w-full px-0" onClick={()=>open(r)}><span className="truncate">{r.title}</span></Button><p className="text-xs opacity-70">{defs[r.kind].label} {r.date&&' · '+day(r.date)} {r.time}</p></div><Pill value={r.status}/></div>)}</div>:<Empty>{empty}</Empty>
}
function Dashboard({db,page,go,open,alerts}){
 const rows=db.rows.filter(r=>!r.archived),m=measures(rows,today()),on=k=>can(db.me.role,k),stats=page==='stats'
 const metrics=[
 ['plans','Ingresos mensuales',euros(m.mrr),CreditCardIcon],['clients','Estudios',m.clients,Building2Icon],['support','Tickets abiertos',m.open,LifeBuoyIcon],['invoices','Pendiente vencido',euros(m.due),ClockIcon],
 ['plans','Suscripciones activas',m.active],['plans','En prueba',m.trial],['plans','Canceladas',m.cancel],['invoices','Cobrado este año',euros(m.annual)],['clients','Altas del mes',m.newClients],['clients','Almacenamiento',m.storage.toFixed(1)+' GB'],['bugs','Incidencias',m.bugs],['ai','Coste IA del mes',euros(m.cost)],['leads','Conversión de ventas',m.sales?Math.round(m.won/m.sales*100)+' %':'—'],['users','Usuarios activos',rows.filter(r=>r.kind==='users'&&r.status==='Activo').length],
 ['tasks','Mis tareas abiertas',rows.filter(r=>r.kind==='tasks'&&r.owner===db.me.id&&r.status!=='Completada').length],['calendar','Hoy',rows.filter(r=>r.kind==='calendar'&&r.date===today()).length],['chat','Conversaciones abiertas',rows.filter(r=>r.kind==='chat'&&r.status==='Abierta').length]
 ].filter(([k])=>on(k))
 const months=m.months
 const upcoming=rows.filter(r=>r.owner===db.me.id&&(r.kind==='calendar'&&r.status==='Programado'||r.kind==='tasks'&&r.status!=='Completada'||r.kind==='leads'&&!['Ganado','Perdido'].includes(r.status))).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')))
 return <div className="grid gap-4">
 <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{metrics.slice(0,stats?metrics.length:4).map(([k,label,value,Icon])=>
 <Card key={label} className="gap-2"><CardHeader className="flex items-center justify-between"><CardDescription>{label}</CardDescription>{Icon&&<Icon className="size-4 opacity-60"/>}</CardHeader><CardContent><Button variant="link" className="px-0 text-foreground" onClick={()=>go(k)}><span className="text-2xl tracking-tight tabular-nums">{value}</span><ArrowUpRightIcon/></Button></CardContent></Card>)}</div>
 {!stats&&<div className="grid gap-4 lg:grid-cols-2"><Section title="Mi agenda" description="Tareas, llamadas y demostraciones por fecha" extra={<Button variant="outline" size="sm" onClick={()=>go('calendar')}><CalendarDaysIcon/>Calendario</Button>}><Links items={upcoming.slice(0,6)} open={open} empty="No tienes citas ni tareas pendientes."/></Section>
 <Section title="Centro de avisos" description="Vencimientos, incidencias y avisos internos" extra={<Badge variant="secondary">{alerts.length}</Badge>}><Links items={alerts.slice(0,6)} open={open} empty="Todo al día."/></Section></div>}
 <div className="grid gap-4 lg:grid-cols-2">
 {on('invoices')&&<Section title="Cobros del año" description={'Total cobrado · '+euros(m.annual)}><Revenue months={months} go={go}/></Section>}
 {on('clients')&&<Section title="Distribución de estudios" description="Estudios registrados por país">{!m.countries.length?<Empty>Añade un estudio para ver su distribución.</Empty>:m.countries.map(([name,total])=><div key={name} className="grid gap-2 pb-3"><div className="flex justify-between"><span>{name}</span><strong>{total}</strong></div><Progress aria-label={name} value={100*total/m.clients}/><span className="text-xs opacity-70">{[...new Set(rows.filter(r=>r.kind==='clients'&&r.country===name).map(r=>r.city).filter(Boolean))].join(' · ')}</span></div>)}</Section>}
 {!stats&&<Section title="Actividad reciente"><Links items={rows.slice(0,5)} open={open} empty="Aún no hay actividad."/></Section>}
 {on('system')&&<Section title="Servicios" extra={<Button variant="ghost" onClick={()=>go('system')}>Ver sistema<ChevronRightIcon/></Button>}><Links items={rows.filter(r=>r.kind==='system'||r.kind==='integrations').slice(0,6)} open={open} empty="Sin revisiones de servicios registradas."/></Section>}
 </div></div>
}
function exportCsv(name,records){
 const cols=Array.from(new Set(records.flatMap(r=>Object.keys(r))))
 function val(s){s=String(s??'');return '"'+(/^[\s=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'}
 const body=[cols,...records.map(r=>cols.map(c=>r[c]))].map(row=>row.map(val).join(';')).join('\r\n')
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\uFEFF',body],{type:'text/csv;charset=utf-8'}));link.download=name+'-'+today()+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
function Agenda({items,open,create}){
 const [month,change]=useState(today().slice(0,7))
 const dt=new Date(month+'-01T12:00Z'),start=(dt.getUTCDay()+6)%7
 function shift(n){dt.setUTCMonth(dt.getUTCMonth()+n);change(dt.toISOString().slice(0,7))}
 return <Section title={dt.toLocaleString('es-ES',{month:'long',year:'numeric'})} extra={<div className="flex gap-1"><Button size="icon" aria-label="Mes anterior" variant="outline" onClick={()=>shift(-1)}><ChevronLeftIcon/></Button><Button variant="outline" onClick={()=>change(today().slice(0,7))}>Hoy</Button><Button variant="outline" size="icon" aria-label="Mes siguiente" onClick={()=>shift(1)}><ChevronRightIcon/></Button></div>}>
 <div className="grid grid-cols-7 gap-px bg-border border rounded-lg overflow-hidden">{['L','M','X','J','V','S','D'].map(d=><div key={d} className="bg-muted text-center py-1">{d}</div>)}
 {Array.from({length:42},(_,i)=>{const d=new Date(dt);d.setUTCDate(i-start+1);const id=d.toISOString().slice(0,10),entries=items.filter(x=>x.date===id).sort((a,b)=>a.time.localeCompare(b.time));return <div key={i} className="min-w-0 min-h-16 md:min-h-24 bg-card p-0.5">
 <Button size="sm" aria-label={'Añadir el '+id} variant={id===today()?'default':'ghost'} className={id.startsWith(month)?'':'opacity-50'} onClick={()=>create({date:id})}>{d.getUTCDate()}</Button>
 {entries.map(x=><Button key={x.id} variant="secondary" size="xs" className="w-full justify-start" onClick={()=>open(x)}><span className="truncate">{x.time} {x.title}</span></Button>)}</div>})}</div></Section>
}
const rel=(db,id)=>db.rows.find(x=>x.id===id)||db.staff.find(x=>x.id===id)||db.studios?.find(x=>x.id===id)
function display(db,f,v){
 if(v==null||v==='')return '—'
 if(f.type==='date')return day(v)
 if(f.type==='money'&&f.name==='amount')return euros(v)
 if(f.type==='percent')return v+' %'
 if(typeof f.type==='string'&&f.type.startsWith('@'))return rel(db,v)?.title||'Restringido'
 return String(v)
}
function List({db,page,open,create}){
 const [q,setQ]=useState(''),[status,filter]=useState(''),[archive,toggle]=useState(false),[mine,only]=useState(page==='tasks'),[index,move]=useState(0),[sort,order]=useState('updated'),[asc,reverse]=useState(false)
 const def=defs[page],security=page==='security',fields=security?[]:fieldsFor(page)
 const items=(security?db.events.map(e=>({id:e.id,title:e.actor_name,status:action[e.action],space:defs[e.kind]?.label,subject:e.label,updated:e.at})):db.rows.filter(r=>r.kind===page&&!!r.archived===archive&&(!mine||r.owner===db.me.id))).filter(r=>(!status||r.status===status)&&[...Object.values(r),rel(db,r.client)?.title,rel(db,r.owner)?.title].join(' ').toLowerCase().includes(q.trim().toLowerCase())).sort((a,b)=>String(a[sort]??'').localeCompare(String(b[sort]??''),'es',{numeric:true})*(asc?1:-1))
 const cols=security?[{name:'title',label:'Empleado'},{name:'status',label:'Acción'},{name:'space',label:'Sección'},{name:'subject',label:'Registro'}]:fields.filter(f=>!['note','body','url'].includes(f.name)).slice(0,5)
 const n=Math.min(index,Math.max(0,Math.ceil(items.length/15)-1))
 return <div className="grid gap-4"><div className="flex flex-wrap gap-2 items-center">
 <div className="relative min-w-36 flex-1"><SearchIcon className="size-4 absolute top-2 left-2 opacity-60"/><Input className="pl-8" aria-label="Buscar" placeholder="Buscar…" value={q} onChange={e=>{setQ(e.target.value);move(0)}}/></div>
 <div className="max-w-full"><Choice label="Estado" value={status} onChange={x=>{filter(x);move(0)}} items={security?Object.values(action):def.states} none={security?'Todas las acciones':'Todos los estados'}/></div>
 {page==='tasks'&&<Button variant="outline" onClick={()=>only(!mine)}>{mine?'Todo el equipo':'Solo mis tareas'}</Button>}
 {!security&&page!=='team'&&<Button variant="outline" aria-pressed={archive} onClick={()=>{toggle(!archive);move(0)}}><ArchiveIcon/>{archive?'Ver activos':'Archivados'}</Button>}
 <Button variant="outline" disabled={!items.length} onClick={()=>exportCsv(page,items.map(r=>Object.fromEntries([...(security?cols:fields).map(f=>[f.label,display(db,f,r[f.name])]),['Actualización',when(r.updated)]])))}><DownloadIcon/>CSV</Button></div>
 {page==='calendar'&&!archive&&<Agenda items={items} open={open} create={create}/>}
 {page==='leads'&&<div className="flex flex-wrap gap-2">{def.states.map(s=><Button variant="secondary" key={s} onClick={()=>filter(s===status?'':s)}>{s} <Badge variant="outline">{db.rows.filter(r=>r.kind===page&&r.status===s&&!!r.archived===archive).length}</Badge></Button>)}</div>}
 {page==='academy'&&<div><Button variant="outline" onClick={()=>window.open('https://doc.moderno.app','_blank','noopener,noreferrer')}>Abrir documentación<ArrowUpRightIcon/></Button></div>}
 {page==='system'&&<p role="status">Última respuesta de la API de Moderno Prueba · {when(db.readAt)}</p>}
 <Card className="gap-2"><CardContent><div className="grid gap-3 sm:hidden">{items.slice(n*15,n*15+15).map(r=><div key={r.id} className="grid gap-1 border-b pb-3"><div className="flex items-center justify-between gap-2">{security?<strong>{r.title}</strong>:<Button variant="link" className="min-w-0 px-0" onClick={()=>open(r)}><span className="truncate">{r.title}</span></Button>}<Pill value={r.status}/></div>{cols.slice(2).map(f=><p className="break-words text-xs" key={f.name}>{f.label} · {display(db,f,r[f.name])}</p>)}<p className="text-xs opacity-70">{when(r.updated)}</p></div>)}</div><div className="hidden sm:block"><Table><TableHeader><TableRow>{[...cols,{name:'updated',label:'Actualización'}].map(f=><TableHead key={f.name}><Button variant="ghost" size="sm" onClick={()=>{reverse(sort===f.name?!asc:true);order(f.name)}}>{f.label} {sort===f.name?(asc?'↑':'↓'):''}</Button></TableHead>)}</TableRow></TableHeader>
 <TableBody>{items.slice(n*15,n*15+15).map(r=><TableRow key={r.id}>{cols.map(f=><TableCell key={f.name} className="max-w-72 truncate">{f.name==='title'&&!security?<Button variant="link" className="max-w-full" onClick={()=>open(r)}><span className="truncate">{r.title}</span></Button>:f.name==='status'?<Pill value={r.status}/>:display(db,f,r[f.name])}</TableCell>)}<TableCell>{when(r.updated)}</TableCell></TableRow>)}</TableBody></Table></div>
 {!items.length&&<Empty>{q||status?'No hay coincidencias.':'Todavía no hay registros en esta vista.'}</Empty>}
 <div className="pt-4 flex gap-2 justify-end items-center"><span className="mr-auto text-muted-foreground">{items.length} {items.length===1?'registro':'registros'}</span><Button variant="outline" size="icon-sm" disabled={n===0} aria-label="Anterior" onClick={()=>move(n-1)}><ChevronLeftIcon/></Button>{n+1} / {Math.max(1,Math.ceil(items.length/15))}<Button variant="outline" size="icon-sm" aria-label="Siguiente" disabled={(n+1)*15>=items.length} onClick={()=>move(n+1)}><ChevronRightIcon/></Button></div>
 </CardContent></Card></div>
}

function Form({db,record,submit,cancel,busy}){
 const key=record.kind, schema=fieldsFor(key)
 const [v,set]=useState(()=>Object.fromEntries(schema.map(f=>[f.name,record[f.name]??(Array.isArray(f.type)?f.type[0]:f.name==='owner'?db.me.id:f.name==='date'?today():f.name==='seats'?1:'')])))
 const [problem,err]=useState(''),[check,confirm]=useState(false)
 function save(e){
  e.preventDefault()
  try{
   const data=validate(key,v)
   if(!check&&(key==='team'||key==='invoices'||record.id&&v.status!==record.status)){confirm(true);return}
   submit('save',{data})
  }catch(e){err(e.message)}
 }
 return <form className="space-y-4" onSubmit={save}><div className="grid gap-4 sm:grid-cols-2">
 {schema.map(({name,label,type,required})=>{
  const id='field-'+name,val=v[name]
  const update=value=>{err('');confirm(false);set({...v,[name]:value})}
  const relation=typeof type==='string'&&type.startsWith('@')
  const options=relation?(type==='@staff'?db.staff.filter(s=>s.status==='Activo'||s.id===val):[...db.rows.filter(r=>r.kind===type.slice(1)&&!r.archived),...(type==='@clients'?db.studios||[]:[])]):type
  const numeric=['integer','percent','money'].includes(type)
  return <div key={id} className={'grid min-w-0 content-start gap-2 '+(type==='area'||name==='title'?'sm:col-span-2':'')}><Label htmlFor={id}>{label}{required?' *':''}</Label>
  {Array.isArray(options)?<><Choice id={id} label={label} items={options} value={val} onChange={update} none={relation?'Seleccionar…':''}/>{relation&&required&&!options.length&&<p className="text-xs">Primero crea un registro en {type==='@clients'?'Clientes':'Equipo'}.</p>}</>:type==='area'?<Textarea id={id} className="cn-input min-h-24 py-2" value={val} maxLength={4000} required={required} onChange={e=>update(e.target.value)}/>:<Input id={id} value={val} type={numeric?'number':type} disabled={key==='team'&&name==='email'&&!!record.id} maxLength={240} min={numeric?0:undefined} max={type==='percent'?100:undefined} step={numeric?(type==='integer'?1:0.01):undefined} required={required} onChange={e=>update(e.target.value)}/>}</div>
 })}</div>
 {problem&&<p className="text-destructive" role="alert">{problem}</p>}
 {check&&<p role="status">Revisa el cambio de {v.title} a «{v.status}»{key==='team'?' con el perfil '+v.role+' para '+v.email:''}. Se registrará en Moderno Prueba.</p>}
 <DialogFooter><Button type="button" disabled={busy} variant="outline" onClick={cancel}>Cancelar</Button><Button type="submit" disabled={busy}><CheckIcon/>{check?'Confirmar cambios':'Guardar'}</Button></DialogFooter></form>
}
const detailsMap={clients:['users','plans','invoices','support','ai','tasks'],support:['bugs']}
function RecordView({db,r,open,edit,submit,create,busy}){
 const k=r.kind,write=can(db.me.role,k,'write')&&r.id!==db.me.id,active=write&&!r.archived
 const [message,setMessage]=useState(''),[confirm,ask]=useState(false),[refund,setRefund]=useState(false)
 const comments=db.comments.filter(x=>x.item===r.id),events=db.events.filter(e=>e.item===r.id)
 function addNote(e){e.preventDefault();if(message.trim())submit('comment',{body:message}).then(ok=>{if(ok)setMessage('')})}
 return <div className="grid gap-4">
 <div className="flex flex-wrap gap-2 items-center"><Pill value={r.status}/>{active&&<Button variant="outline" onClick={edit}>Editar</Button>}
 {write&&k!=='team'&&<Button variant="ghost" disabled={busy} onClick={()=>ask(!confirm)}>{r.archived?'Recuperar':'Archivar'}</Button>}
 {active&&k==='leads'&&can(db.me.role,'clients','write')&&<Button variant="outline" onClick={()=>create('clients',{title:r.title,email:r.email,phone:r.phone,note:'Oportunidad · '+r.title})}>Crear ficha de cliente</Button>}
 {active&&k==='invoices'&&r.stripe&&<Button variant="outline" disabled={busy} onClick={()=>submit('stripe',{})}>Conciliar con Stripe de pruebas</Button>}
 {active&&k==='invoices'&&r.stripe&&r.status==='Cobrada'&&<Button variant="outline" disabled={busy} onClick={()=>setRefund(!refund)}>Devolución de prueba</Button>}
 {k==='bugs'&&<Button variant="outline" onClick={()=>window.open('https://github.com/estudiomoderno/moderno.app/issues/new','_blank','noopener,noreferrer')}>Abrir Taller<ArrowUpRightIcon/></Button>}
 </div>
 {refund&&r.status==='Cobrada'&&<div className="flex flex-wrap gap-2 rounded-lg border p-3"><p>¿Devolver {euros(r.amount)} de la factura {r.title} en Stripe de pruebas?</p><Button variant="outline" onClick={()=>setRefund(false)}>Cancelar</Button><Button disabled={busy} onClick={()=>submit('refund',{confirm:true})}>Confirmar devolución de prueba</Button></div>}
 {confirm&&<div className="flex flex-wrap items-center gap-2 rounded-lg border p-3"><span>¿{r.archived?'Recuperar':'Archivar'} «{r.title}»?</span><Button variant="outline" onClick={()=>ask(false)}>Cancelar</Button><Button disabled={busy} onClick={()=>submit(r.archived?'restore':'archive',{})}>Confirmar</Button></div>}
 <dl className="grid grid-cols-2 gap-3">{fieldsFor(k).slice(2).filter(f=>r[f.name]!=null).map(f=>{
 const value=r[f.name],item=rel(db,value)
 return <div className={f.type==='area'?'col-span-2':'min-w-0'} key={f.name}><dt className="text-xs opacity-70">{f.label}</dt><dd className="whitespace-pre-wrap break-words">{f.type==='url'?<a className="text-primary underline" href={value} target="_blank" rel="noreferrer">Abrir enlace</a>:item?.kind&&can(db.me.role,item.kind)?<Button variant="link" className="px-0" onClick={()=>open(item)}>{item.title}</Button>:display(db,f,value)}</dd></div>})}</dl>
 {k==='partners'&&<p>Comisión calculada · {euros(r.amount*r.rate/100)}</p>}
 {k==='ai'&&<div className="grid gap-2">Consumo · {r.credits} de {r.limit}<Progress value={Math.min(100,100*r.credits/(r.limit||1))} aria-label="Créditos utilizados"/></div>}
 {detailsMap[k]?.filter(key=>can(db.me.role,key)).map(key=>{
   const linked=db.rows.filter(row=>row.kind===key&&!row.archived&&(row.client===r.id||row.ticket===r.id))
   return <div key={key} className="border-t pt-2"><div className="flex gap-2 items-center"><strong>{defs[key].label}</strong><Badge variant="secondary">{linked.length}</Badge>{!r.archived&&can(db.me.role,key,'write')&&<Button variant="ghost" size="sm" onClick={()=>create(key,k==='support'?{ticket:r.id,title:r.title,priority:r.priority}:{client:r.id})}><PlusIcon/>Añadir {defs[key].singular}</Button>}</div>{!!linked.length&&<Links items={linked} open={open}/>}</div>
 })}
 <div className="grid gap-3 border-t pt-3"><strong>{k==='chat'?'Mensajes del equipo':'Notas internas'}</strong>
 {comments.map(c=><div key={c.id}><p className="text-xs opacity-70">{c.author} · {when(c.at)}</p><p className="whitespace-pre-wrap break-words">{c.body}</p></div>)}
 {active&&<form className="flex gap-2" onSubmit={addNote}><Input aria-label="Comentario interno" value={message} placeholder={k==='chat'?'Escribe al equipo…':'Añade una nota interna…'} maxLength={4000} onChange={e=>setMessage(e.target.value)}/><Button disabled={busy||!message.trim()} type="submit">{k==='chat'?'Enviar':'Añadir'}</Button></form>}</div>
 {!!events.length&&<details><summary className="cursor-pointer">Historial de la ficha</summary>{events.map(e=><p key={e.id} className="mt-2 text-xs">{when(e.at)} · {e.actor_name} · {action[e.action]}</p>)}</details>}</div>
}
function Console({initial,leave}){
 const [db,update]=useState({...initial,readAt:Date.now()}),[page,setPage]=useState('home'),[modal,show]=useState(null),[error,fail]=useState(''),[busy,lock]=useState(false),[notice,setNotice]=useState(''),[dark,theme]=useState(()=>localStorage.getItem('ma-theme')==='dark')
 const version=useRef(0),working=useRef(false),activity=useRef(Date.now())
 const def=defs[page],alerts=dashboardRules(db.rows),r=modal?.r
 function go(key){if(key&&can(db.me.role,key)){setPage(key);show(null);fail('');setNotice('')}}
 const open=record=>{fail('');show({r:record})}
 const create=(key,values={})=>{fail('');show({r:{kind:key,...values},edit:true})}
 function problem(e){if(e.status===401||e.status===403)leave('Tu sesión ha caducado o ya no tienes acceso.');else fail(e.status?e.message:'No se pudo actualizar. Comprueba la conexión y vuelve a cargar los datos.')}
 async function refresh(){
  const id=++version.current
  const snapshot=await request('read')
  if(id===version.current){
   if(snapshot.me.role!==db.me.role){leave('Tu perfil ha cambiado. Vuelve a iniciar sesión.');return}
   update({...snapshot,readAt:Date.now()})
   show(prev=>prev?.r?.id&&!prev.edit?{...prev,r:snapshot.rows.find(x=>x.id===prev.r.id)||prev.r}:prev)
  }
  return snapshot
 }
 async function mutate(op,data){
  if(working.current)return false
  working.current=true;lock(true);fail('');setNotice('')
  let saved=false
  try{
   const result=await request(op,{kind:r.kind,id:r.id,rev:r.rev,...data});saved=true
   const snapshot=await refresh()
   if(op==='archive'||op==='restore'){show(null)}else{const found=snapshot.rows.find(row=>row.id===result.id);if(found)open(found);else show(null)}
   setNotice('Cambio guardado en Moderno Prueba.');return true
  }catch(e){if(saved){show(null);fail('Cambio registrado. Actualiza la lista para verlo.')}else problem(e);return false}
  finally{lock(false);working.current=false}
 }
 useEffect(()=>{
  document.documentElement.classList.toggle('dark',dark);document.body.classList.toggle('dark',dark);localStorage.setItem('ma-theme',dark?'dark':'light')
  return ()=>{document.documentElement.classList.remove('dark');document.body.classList.remove('dark')}
 },[dark])
 useEffect(()=>{
  function tick(){activity.current=Date.now()}
  window.addEventListener('keydown',tick);window.addEventListener('pointerdown',tick)
  const timer=setInterval(()=>{if(Date.now()-activity.current>1800000){leave('Sesión cerrada por inactividad.');return}
    if(!working.current&&!document.hidden)refresh().catch(problem)
  },page==='chat'?10000:60000)
  return ()=>{clearInterval(timer);window.removeEventListener('keydown',tick);window.removeEventListener('pointerdown',tick)}
 },[page])
 const tools=<div className="style-nova flex gap-1 items-center"><Badge variant="secondary">Moderno Prueba</Badge>
 <Button variant="ghost" size="icon-sm" aria-label="Centro de avisos" onClick={()=>show({alerts:true})}><BellIcon/>{alerts.length||null}</Button>
 <Button variant="ghost" size="icon-sm" aria-label="Cambiar tema" onClick={()=>theme(!dark)}>{dark?<SunIcon/>:<MoonIcon/>}</Button>
 <Button variant="ghost" size="icon-sm" aria-label="Cerrar sesión" onClick={()=>leave()}><LogOutIcon/></Button></div>
 const dismiss=()=>{if(!busy){show(null);fail('')}}
 return <Shell db={db} page={page} go={go} leave={()=>leave()} tools={tools}>
 <div className="mx-auto w-full max-w-[1500px] grid gap-5 p-3 sm:p-6">
 <div className="flex flex-wrap gap-3 items-center"><div className="mr-auto min-w-0"><p className="text-xs opacity-70">{groups[def.g]} · {db.me.role}</p><h1 className="text-2xl font-semibold tracking-tight">{page==='home'?'Centro de control':def.label}</h1></div>
 <Button variant="outline" size="icon" aria-label="Actualizar" disabled={busy} onClick={()=>{fail('');setNotice('');refresh().catch(problem)}}><RefreshCwIcon/></Button>
 {can(db.me.role,page,'write')&&<Button onClick={()=>create(page)}><PlusIcon/>Añadir {def.singular}</Button>}
 {page==='home'&&<Button onClick={()=>create('tasks')}><PlusIcon/>Nueva tarea</Button>}
 {page==='stats'&&<Button variant="outline" onClick={()=>window.print()}>Imprimir informe</Button>}</div>
 {notices[page]&&<p className="text-muted-foreground">{notices[page]}</p>}
 {!modal&&error&&<p role="alert" className="text-destructive">{error}</p>}
 {!modal&&notice&&<p role="status" className="text-success">{notice}</p>}
 {['home','stats'].includes(page)?<Dashboard {...{db,page,go,open,alerts}}/>:<List key={page} {...{db,page,open}} create={v=>create(page,v)}/>}
 </div>
 {modal&&<Dialog open onOpenChange={v=>{if(!v)dismiss()}}><DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
 <DialogHeader><DialogTitle className="pr-8 break-words">{modal.alerts?'Centro de avisos':modal.edit?(r.id?'Editar ':'Añadir ')+defs[r.kind].singular:r.title}</DialogTitle><DialogDescription>{modal.alerts?'Avisos de los módulos a los que tienes acceso.':defs[r.kind].label+' · '+(notices[r.kind]||'Moderno Prueba')}</DialogDescription></DialogHeader>
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 {modal.alerts?<Links items={alerts} open={open}/>:modal.edit?<Form key={r.kind+(r.id||'')} db={db} busy={busy} record={r} cancel={()=>r.id?open(r):dismiss()} submit={mutate}/>:<RecordView key={r.id} {...{db,r,open,busy,create}} edit={()=>show({r,edit:true})} submit={mutate}/>}
 </DialogContent></Dialog>}
 </Shell>
}
function App(){
 const [initial,enter]=useState(null),[reason,say]=useState(''),[fromEmail,clearReturn]=useState(consumeEmailReturn)
 function leave(message=''){
  if(session)request('logout').catch(()=>{})
  setSession(null);enter(null);say(message);clearReturn('')
 }
 if(window.top!==window.self)return null
 return initial?<Console initial={initial} leave={leave}/>:<Access onEnter={enter} reason={reason} fromEmail={fromEmail}/>
}
createRoot(document.getElementById('root')).render(<App/>)
