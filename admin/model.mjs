// Shared by the browser and the authenticated Edge Function. Only keys in this schema are writable.
export const roles = ['Superadministrador','Dirección','Comercial','Administración','Soporte','Desarrollo','Marketing','Formación']
export const groups = ['Trabajo diario','Clientes y negocio','Plataforma','Dirección']
const f = (name,label,type='text',required=false) => ({name,label,type,required})
const date = (label='Fecha')=>f('date',label,'date',true)
const owner = f('owner','Responsable','@staff',true)
const client = f('client','Estudio','@clients',true)
const mail = f('email','Correo electrónico','email',true)
const phone = f('phone','Teléfono','tel')
const price = (label='Importe (€)')=>f('amount',label,'money',true)
const note = f('note','Notas internas','area')
const link = (label='Enlace')=>f('url',label,'url')
const priority=f('priority','Prioridad',['Normal','Alta','Urgente'],true)
const countries=f('country','País','text',true)
const city=f('city','Ciudad')
const work='Pendiente|En curso|En espera|Completada'
const active='Activo|Suspendido|Baja'
const config=(g,label,singular,title,states,fields=[],read='01',write=read)=>({g,label,singular,title,states:states?states.split('|'):[],fields,read,write})
export const defs={
 home:config(0,'Inicio','','','',[],'01234567',''),
 tasks:config(0,'Mis tareas','tarea','Tarea',work,[owner,date('Vencimiento'),priority,f('client','Estudio','@clients'),note],'01234567'),
 calendar:config(0,'Calendario','evento','Asunto','Programado|Realizado|Cancelado',[date(),f('time','Hora de Madrid','time',true),owner,f('category','Tipo',['Reunión','Demostración','Llamada','Seguimiento'],true),link('Videollamada'),note],'01234567'),
 chat:config(0,'Conversaciones','conversación','Asunto','Abierta|Cerrada',[f('channel','Canal',['General','Comercial','Operaciones','Producto','Formación'],true),f('body','Mensaje inicial','area',true)],'01234567'),
 clients:config(1,'Clientes','estudio','Nombre del estudio',active,[mail,phone,countries,city,f('contact','Contacto'),f('storage','Almacenamiento (GB)','money'),f('lastSeen','Última actividad','date'),note],'012347','012'),
 users:config(1,'Usuarios','usuario','Nombre',active,[client,mail,f('access','Acceso',['Propietario','Administrador','Miembro','Invitado'],true),f('lastSeen','Última conexión','date'),note],'01234','014'),
 leads:config(1,'CRM comercial','oportunidad','Empresa o contacto','Nuevo|Contactado|Demostración|Propuesta|Ganado|Perdido',[owner,date('Próximo contacto'),mail,phone,f('amount','Previsión (€)','money'),f('source','Origen'),note],'0126','012'),
 plans:config(1,'Suscripciones','suscripción','Plan','Prueba|Activa|Impagada|Cancelada',[client,price('Cuota mensual (€)'),date('Próxima renovación'),f('extras','Complementos'),f('seats','Licencias','integer',true),note],'01234','013'),
 invoices:config(1,'Facturación','factura','Número de factura','Pendiente|Cobrada|Impagada|Reembolsada|Anulada',[client,price(),date('Emisión'),f('due','Vencimiento','date',true),f('paid','Fecha de cobro','date'),f('stripe','Identificador de pago de prueba'),note],'013','03'),
 promos:config(1,'Promociones','promoción','Código','Borrador|Activa|Caducada',[f('discount','Descuento (%)','percent',true),date('Caducidad'),f('days','Días de prueba','integer'),note],'01236','0136'),
 education:config(1,'Educación','solicitud','Centro educativo','En revisión|Aprobada|Rechazada|Caducada',[mail,f('category','Programa',['Estudiante','Profesor','Campus'],true),date('Validez'),owner,note],'0127','017'),
 partners:config(1,'Colaboradores','colaborador','Nombre',active,[mail,f('category','Perfil',['Afiliado','Embajador','Socio'],true),f('rate','Comisión (%)','percent',true),price('Ventas atribuidas (€)'),note],'01236','0126'),
 support:config(2,'Soporte técnico','ticket','Consulta','Abierto|En curso|Espera del cliente|Resuelto',[client,priority,owner,date('Seguimiento'),f('body','Descripción','area',true),note],'014'),
 bugs:config(2,'Incidencias','incidencia','Incidencia','Nueva|En análisis|En desarrollo|En pruebas|Resuelta',[priority,owner,f('ticket','Ticket de origen','@support'),f('body','Pasos para reproducir sin datos personales','area',true),link('Enlace al Taller')],'0145'),
 releases:config(2,'Actualizaciones','versión','Versión','Planificada|En desarrollo|En pruebas|Validada|Retirada',[date(),owner,link('Pull request'),f('body','Cambios','area',true)],'014567','015'),
 academy:config(2,'Academia','guía','Título','Borrador|En revisión|Validada|Archivada',[owner,link('Página de GitBook'),f('body','Contenido','area',true)],'01467','017'),
 news:config(2,'Comunicaciones','comunicación','Asunto','Borrador|En revisión|Aprobada|Archivada',[f('category','Canal',['Aviso interno','Aplicación','Correo'],true),date('Fecha prevista'),f('audience','Destinatarios','text',true),f('body','Mensaje','area',true)],'012467','016'),
 brands:config(2,'Marcas','marca','Fabricante','En revisión|Activa|Suspendida',[f('contact','Contacto'),mail,link('Catálogo'),f('products','Productos','integer'),note],'01267','016'),
 ai:config(2,'Inteligencia artificial','consumo','Servicio','Normal|Aviso|Limitado',[client,date('Periodo'),f('credits','Créditos utilizados','integer',true),f('limit','Límite','integer',true),price('Coste (€)'),note],'0135','015'),
 integrations:config(2,'Integraciones','integración','Servicio','Pendiente|Verificada|Incidencia|Desactivada',[date('Última revisión'),owner,link('Documentación'),note],'0145','015'),
 stats:config(3,'Estadísticas','','','',[],'01',''),
 team:config(3,'Equipo','empleado','Nombre','Activo|Suspendido',[mail,f('role','Perfil',roles,true),f('department','Departamento')],'01','0'),
 system:config(3,'Sistema','revisión','Componente','Pendiente|Operativo|Degradado|Interrumpido',[date('Comprobación'),f('category','Sistema',['Servidor','Base de datos','Almacenamiento','Red','Aplicación'],true),f('latency','Latencia (ms)','integer'),note],'015','015'),
 security:config(3,'Seguridad','','','',[],'01',''),
 settings:config(3,'Configuración','regla','Regla','Activa|Inactiva',[f('category','Parámetro',['Horas de atención de soporte','Días de aviso de renovación','Umbral de créditos (%)'],true),f('value','Valor','integer',true),note],'01','0')
}
export const can=(role,key,mode='read')=>Object.hasOwn(defs,key)&&defs[key][mode].includes(String(roles.indexOf(role)))
export const fieldsFor=key=>[f('title',defs[key].title,'text',true),f('status','Estado',defs[key].states,true),...defs[key].fields]
export function validate(key,raw){
 if(!Object.hasOwn(defs,key)||!defs[key].write||!raw||typeof raw!=='object') throw Error('Sección no editable')
 const out={}
 for(const {name,label,type,required} of fieldsFor(key)){
  let v=String(raw[name]??'').trim()
  if(!v){if(required)throw Error('Falta el campo «'+label+'»'); continue}
  let valid=v.length<=(type==='area'?4000:240)
  if(Array.isArray(type))valid=valid&&type.includes(v)
  else if(type.startsWith('@'))valid=/^[a-f0-9-]{36}$/.test(v)
  else if(type==='email'){v=v.toLowerCase();valid=valid&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)}
  else if(type==='url')valid=valid&&/^https:\/\/[^\s/]+/i.test(v)&&new URL(v).protocol==='https:'
  else if(type==='date')valid=/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
  else if(type==='time')valid=/^([01]\d|2[0-3]):[0-5]\d$/.test(v)
  else if(['integer','money','percent'].includes(type)){
   valid=/^\d{1,9}(\.\d{1,2})?$/.test(v)&&!(type==='integer'&&!Number.isInteger(+v))&&!(type==='percent'&&+v>100)
   v=Number(v)
  }
  if(!valid)throw Error('Revisa el campo «'+label+'»')
  out[name]=v
 }
 if(key==='invoices'&&(out.due<out.date||out.paid&&out.paid<out.date||out.status==='Cobrada'&&!out.paid))throw Error('Revisa las fechas de emisión, vencimiento y cobro')
 if(key==='plans'&&!out.seats)throw Error('Indica al menos una licencia')
 if(key==='settings'&&(!out.value||(out.category.includes('%')&&out.value>100)))throw Error('Valor de regla no válido')
 return out
}
export function measures(rows,day){
 const of=(k)=>rows.filter(r=>r.kind===k&&!r.archived)
 const count=(k,s)=>of(k).filter(r=>r.status===s).length
 const sum=(k,test,field='amount')=>of(k).filter(test).reduce((s,r)=>s+(Number(r[field])||0),0)
 const sales=of('leads').filter(r=>['Ganado','Perdido'].includes(r.status)).length
 const y=day.slice(0,4)
 const countries=new Map()
 for(const c of of('clients'))countries.set(c.country,1+(countries.get(c.country)||0))
 return {mrr:sum('plans',r=>r.status==='Activa'),annual:sum('invoices',r=>r.status==='Cobrada'&&r.paid?.startsWith(y)),due:sum('invoices',r=>r.status==='Impagada'||r.status==='Pendiente'&&r.due<day),
 active:count('plans','Activa'),trial:count('plans','Prueba'),cancel:count('plans','Cancelada'),open:of('support').length-count('support','Resuelto'),
 bugs:of('bugs').length-count('bugs','Resuelta'),storage:sum('clients',()=>true,'storage'),cost:sum('ai',r=>r.date?.startsWith(day.slice(0,7))),
 newClients:of('clients').filter(r=>r.created?.startsWith(day.slice(0,7))).length,clients:of('clients').length,won:count('leads','Ganado'),sales,
 countries:[...countries].sort((a,b)=>b[1]-a[1]),months:Array.from({length:12},(_,i)=>{const month=y+'-'+String(i+1).padStart(2,'0');return {month,paid:sum('invoices',r=>r.status==='Cobrada'&&r.paid?.startsWith(month))}})}
}
