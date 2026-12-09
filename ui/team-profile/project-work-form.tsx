import { useEffect, useState, type FormEvent } from 'react'
import { CopyIcon } from 'lucide-react'
import { Button } from './vendor/reui/button'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from './vendor/reui/alert-dialog'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './vendor/reui/dialog'
import { Field, FieldGroup, FieldLabel } from './vendor/reui/field'
import { Input } from './vendor/reui/input'
import { Textarea } from './vendor/reui/textarea'
import { WorkSelect, workStatuses, type Chapter, type WorkStatus } from './project-work-followup'

export type WorkAction = {type:string;key?:string;expected?:string;value?:Record<string,unknown>}
export type WorkViewContext = {view:'timeline'|'followup';date:string;scale:'day'|'week'|'month'|'quarter'|'year';closed:string[];zoom:number;treeWidth:number|null}
export type WorkDialog = {kind:'chapter'|'work'|'delete'|'load-template'|'save-template'|'settings'|'share';
 action?:WorkAction;title?:string;description?:string;chapter?:string;start?:string;end?:string;color?:string;assignee?:string;progress?:number;status?:WorkStatus}
const scales=[{value:'day',label:'Día'},{value:'week',label:'Semana'},{value:'month',label:'Mes'},{value:'quarter',label:'Trimestre'},{value:'year',label:'Año'}]

export function ProjectWorkForm({modal,chapters,templates,share,context,onContext,commit,onClose,editable,container}: {
 modal:WorkDialog;chapters:Chapter[];templates:{value:string;label:string}[];share:string;context:WorkViewContext;
 onContext:(next:Partial<WorkViewContext>)=>void;commit:(action:WorkAction)=>Promise<void>;onClose:()=>void;editable:boolean;container:HTMLElement
}) {
  const kind=modal.kind,chapter=kind==='chapter',work=kind==='work'
  const [values,setValues]=useState({title:modal.title||'',description:modal.description||'',assignee:modal.assignee||'',chapter:modal.chapter||'',
    start:modal.start||'',end:modal.end||'',color:modal.color||'#E8C9B8',status:modal.status||'pending',progress:String(modal.progress??0)})
  const [template,setTemplate]=useState(templates[0]?.value||''),[scale,setScale]=useState(context.scale)
  const [initial]=useState(values)
  const [resetView,setResetView]=useState(false),[copied,setCopied]=useState(false)
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  const existing=Boolean(modal.action?.key)
  useEffect(()=>{
    if(!editable||!(chapter||work||kind==='save-template')||values===initial)return
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[editable,chapter,work,kind,values,initial])
  const set=(key:keyof typeof values,value:string)=>setValues(previous=>({...previous,[key]:value}))
  const close=(open:boolean,details:{cancel:()=>void})=>{if(!open){details.cancel();if(!busy)onClose()}}
  const title=chapter?(existing?'Editar capítulo':'Nuevo capítulo'):work?(existing?(editable?'Editar trabajo':'Ver trabajo'):'Nuevo trabajo'):
    kind==='load-template'?'Cargar plantilla de obra':kind==='save-template'?'Guardar como plantilla':kind==='share'?'Compartir con contratistas':kind==='settings'?'Ajustes de planificación':
    modal.action?.key?.startsWith('chapter:')?'Eliminar capítulo':'Eliminar trabajo'
  async function submit(event?:FormEvent) {
    event?.preventDefault()
    if(busy)return
    setBusy(true);setError('')
    try{
      if(kind==='settings')onContext({scale,...(resetView?{treeWidth:null,zoom:1}:{})})
      else if(kind==='share'){
        await navigator.clipboard.writeText(share);if(!copied)setCopied(true);return
      }else if(kind==='delete'&&modal.action)await commit(modal.action)
      else if(modal.action)await commit({...modal.action,value:kind==='load-template'?{template}:values})
      onClose()
    }catch(cause){setError(cause instanceof Error?cause.message:'No se pudo completar el cambio.')}
    finally{setBusy(false)}
  }
  if(kind==='delete')return <AlertDialog open onOpenChange={close}>
    <AlertDialogContent container={container}>
      <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>
        ¿Eliminar «{modal.title}» {modal.action?.key?.startsWith('chapter:')?'y todos sus trabajos de la planificación?':'de la planificación?'}
      </AlertDialogDescription></AlertDialogHeader>
      {error&&<p role="alert" className="text-destructive text-sm">{error}</p>}
      <AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
        <Button type="button" variant="destructive" disabled={busy} onClick={()=>void submit()}>{busy?'Guardando…':'Eliminar'}</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
  return <Dialog open onOpenChange={close}>
    <DialogContent container={container} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg" showCloseButton={!busy}>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>
        {chapter?'Define el capítulo y, si lo necesitas, su intervalo previsto.':work?'Planificación y avance de un trabajo de ejecución.':kind==='load-template'?'Añade capítulos y trabajos de la plantilla a la obra actual.':kind==='save-template'?'Guarda la estructura y las descripciones para reutilizarlas en otra obra.':kind==='share'?'Cualquier persona con este enlace puede consultar el portal de obra habilitado.':'Ajusta cómo se muestra el cronograma.'}
      </DialogDescription></DialogHeader>
      <form id="project-work-edit" onSubmit={submit}><FieldGroup className="gap-4">
        {(chapter||work||kind==='save-template')&&<Field>
          <FieldLabel htmlFor="obra-title">Nombre</FieldLabel><Input autoFocus id="obra-title" required value={values.title} maxLength={200} disabled={!editable||busy} onChange={event=>set('title',event.target.value)}/>
        </Field>}
        {chapter&&<Field><FieldLabel htmlFor="obra-color">Color</FieldLabel>
          <Input id="obra-color" type="color" value={values.color} className="w-20 p-1" disabled={!editable||busy} onChange={event=>set('color',event.target.value)}/>
        </Field>}
        {work&&<>
          <Field><FieldLabel htmlFor="obra-chapter">Capítulo</FieldLabel>
            <WorkSelect id="obra-chapter" label="Capítulo" value={values.chapter} items={chapters.map(row=>({value:row.key,label:row.title}))} onChange={next=>set('chapter',next)} container={container} disabled={!editable||busy}/>
          </Field>
          <Field><FieldLabel htmlFor="obra-description">Descripción</FieldLabel>
            <Textarea id="obra-description" rows={3} maxLength={4000} value={values.description} disabled={!editable||busy} onChange={event=>set('description',event.target.value)}/>
          </Field>
          <Field><FieldLabel htmlFor="obra-assignee">Responsable o industrial</FieldLabel>
            <Input id="obra-assignee" maxLength={200} value={values.assignee} disabled={!editable||busy} onChange={event=>set('assignee',event.target.value)}/>
          </Field>
        </>}
        {(chapter||work)&&<div className="grid grid-cols-2 gap-3">
          <Field className="min-w-0"><FieldLabel htmlFor="obra-start">Inicio</FieldLabel><Input id="obra-start" type="date" value={values.start} disabled={!editable||busy} onChange={event=>set('start',event.target.value)}/></Field>
          <Field className="min-w-0"><FieldLabel htmlFor="obra-end">Fin</FieldLabel><Input id="obra-end" type="date" value={values.end} min={values.start||undefined} disabled={!editable||busy} onChange={event=>set('end',event.target.value)}/></Field>
        </div>}
        {work&&<div className="grid grid-cols-2 gap-3">
          <Field><FieldLabel htmlFor="obra-state">Estado</FieldLabel>
            <WorkSelect id="obra-state" label="Estado" value={values.status} items={Object.entries(workStatuses).map(([value,label])=>({value,label}))}
              onChange={state=>setValues(previous=>({...previous,status:state as WorkStatus,progress:state==='done'?'100':state==='pending'?'0':previous.status==='active'?previous.progress:''}))} container={container} disabled={!editable||busy}/>
          </Field>
          <Field><FieldLabel htmlFor="obra-progress">Ejecución (%)</FieldLabel>
            <Input id="obra-progress" type="number" required min={0} max={100} step={1} value={values.progress} disabled={!editable||busy}
              onChange={event=>{const progress=event.target.value;setValues(previous=>({...previous,progress,status:progress===''?previous.status:Number(progress)===0?'pending':Number(progress)===100?'done':'active'}))}}/>
          </Field>
        </div>}
        {kind==='load-template'&&<Field><FieldLabel htmlFor="obra-template">Plantilla</FieldLabel>
          <WorkSelect id="obra-template" label="Plantilla" value={template} items={templates} onChange={setTemplate} container={container} disabled={busy}/>
        </Field>}
        {kind==='settings'&&<>
          <Field><FieldLabel htmlFor="obra-scale">Escala temporal</FieldLabel><WorkSelect id="obra-scale" label="Escala temporal" value={scale} items={scales} onChange={value=>setScale(value as WorkViewContext['scale'])} container={container}/></Field>
          <Button type="button" variant={resetView?'secondary':'outline'} aria-pressed={resetView} onClick={()=>setResetView(!resetView)}>Restablecer zoom y ancho</Button>
        </>}
        {kind==='share'&&<Field><FieldLabel htmlFor="obra-share">Enlace del portal de obra</FieldLabel><Input id="obra-share" readOnly value={share}/></Field>}
        {error&&<p role="alert" className="text-destructive text-sm">{error}</p>}
      </FieldGroup></form>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" disabled={busy}/>} onClick={onClose}>{kind==='share'||!editable?'Cerrar':'Cancelar'}</DialogClose>
        {(editable||kind==='settings')&&<Button type="submit" form="project-work-edit" disabled={busy||kind==='load-template'&&!template||kind==='share'&&!share}>
          {kind==='share'&&<CopyIcon aria-hidden="true"/>}{busy?'Guardando…':kind==='share'?(copied?'Copiado':'Copiar enlace'):kind==='load-template'?'Cargar plantilla':'Guardar'}
        </Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
