"use client"

import {useMemo,useRef,useState,useSyncExternalStore,type FormEvent} from "react"
import {type ColumnDef,type ExpandedState,type RowSelectionState,useTable} from "@tanstack/react-table"
import {ChevronRightIcon,CopyIcon,EllipsisIcon,FolderIcon,PlusIcon,SearchIcon} from "lucide-react"
import {Badge} from "./vendor/reui/badge"
import {Button} from "./vendor/reui/button"
import {Card,CardContent} from "./vendor/reui/card"
import {Checkbox} from "./vendor/reui/checkbox"
import {Input} from "./vendor/reui/input"
import {InputGroup,InputGroupAddon,InputGroupInput} from "./vendor/reui/input-group"
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from "./vendor/reui/select"
import {Textarea} from "./vendor/reui/textarea"
import {Frame,FrameDescription,FrameFooter,FrameHeader,FramePanel,FrameTitle} from "./vendor/reui/frame"
import {Sheet,SheetClose,SheetContent,SheetDescription,SheetFooter,SheetHeader,SheetTitle} from "./vendor/reui/sheet"
import {DataGrid,DataGridContainer,dataGridFeatures,type DataGridFeatures} from "./vendor/reui/data-grid/data-grid"
import {DataGridScrollArea} from "./vendor/reui/data-grid/data-grid-scroll-area"
import {DataGridTable,DataGridTableRowExpand,DataGridTableRowSelect} from "./vendor/reui/data-grid/data-grid-table"
import {Filters} from "./vendor/reui/filters/filters"
import {createFilterQuery,createFilterRule,flattenFilterConditions,isFilterRule} from "./vendor/reui/filters/filters-query"
import type {FilterField,FilterNode} from "./vendor/reui/filters/filters-types"
import {CalendarPortal} from "./calendar-ui/portal"
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger} from "./calendar-ui/dropdown-menu"

type Item={
  id:number | string; name:string; code?:string; cat?:string; chapterCode?:string; chapterOrder?:number;
  tipo?:string; itemType?:string; unit?:string; price?:number | null; cost?:number | null; currency?:string;
  priceStatus?:string; costReview?:boolean;
  desc?:string; notes?:string | null;
  costBreakdown?:{labor:number | null; materials:number | null; equipment:number | null};
}
type Node={id:string;code:string;name:string;children?:Node[];item?:Item}
type Editor={item:Item|null;duplicate?:boolean}
type Change=Partial<Pick<Item,"name"|"code"|"cat"|"itemType"|"unit"|"price"|"cost"|"desc"|"notes">> & Partial<NonNullable<Item["costBreakdown"]>>
type Unit=[value:string,symbol:string,label:string]
type Props={rows:Item[];units:Unit[];normalizeUnit:(unit?:string)=>string;costOf:(item:Item)=>number|null;canEdit:boolean;currency:string;onSave:(id:Item["id"]|null,changes:Change,expected?:Item|null)=>boolean;onArchive:(id:Item["id"])=>void;container:HTMLElement}

const typeOf=(item:Item)=>item.itemType||item.tipo||"Servicio"
const review=(item:Item)=>item.priceStatus==="revisar"||item.costReview===true
const itemKey=(item:Item)=>"item:"+item.id
const compactQuery="(max-width: 900px)"
const compact=()=>window.matchMedia(compactQuery).matches
function subscribeCompact(onChange:()=>void){
  const media=window.matchMedia(compactQuery)
  media.addEventListener("change",onChange)
  return ()=>media.removeEventListener("change",onChange)
}
const filterLabels={chapter:"Capítulo",type:"Tipo",unit:"Unidad",review:"Estado de revisión"} as const
const filterKeys=Object.keys(filterLabels) as (keyof typeof filterLabels)[]
const seed=createFilterQuery(filterKeys.map(id=>createFilterRule({id,path:[id],operator:"is_any_of"})),"and")
const normalize=(text:unknown)=>String(text??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
const valueOf=(item:Item,key:string)=>key==="chapter"?item.cat||"":key==="type"?typeOf(item):
  key==="unit"?item.unit||"":review(item)?"pending":"ready"
function matches(item:Item,node:FilterNode):boolean|null{
  if(isFilterRule(node)){
    const values=Array.isArray(node.value)?node.value:[node.value]
    const active=values.filter(value=>value!=null&&value!=="")
    if(!active.length)return null
    const included=active.includes(valueOf(item,node.path[0]))
    return node.negated?!included:included
  }
  const results=node.rules.map(rule=>matches(item,rule)).filter(value=>value!==null)
  if(!results.length)return null
  return node.combinator==="or"?results.some(Boolean):results.every(Boolean)
}

const breakdown=[
  ["labor","Mano de obra"],["materials","Materiales"],["equipment","Maquinaria y medios auxiliares"],
] as const

function CatalogDetails({item,format}:{item:Item;format:(price:number|null|undefined,item:Item)=>string}) {
  return <div data-catalog-details className="catalog-item-detail grid gap-3 bg-muted/40 p-3 text-sm">
    <div><h3 className="font-medium">Descripción breve</h3><p className="whitespace-pre-wrap wrap-anywhere text-muted-foreground">{item.desc||"Sin descripción registrada"}</p></div>
    <div><h3 className="font-medium">Tipo</h3><p className="text-muted-foreground">{typeOf(item)}</p></div>
    <dl className="grid gap-2 sm:grid-cols-3">
      {breakdown.map(([key,label])=><div key={key} className="min-w-0">
        <dt className="text-muted-foreground">{label}</dt>
        <dd className="font-medium tabular-nums">{format(item.costBreakdown?.[key],item)}</dd>
      </div>)}
    </dl>
    <div><h3 className="font-medium">Notas y observaciones</h3><p className="whitespace-pre-wrap wrap-anywhere text-muted-foreground">{item.notes||"Sin notas registradas"}</p></div>
  </div>
}

function EditSheet({editor,rows,units,normalizeUnit,costOf,container,onClose,onSave}:{
  editor:Editor|null;rows:Item[];units:Unit[];normalizeUnit:Props["normalizeUnit"];costOf:Props["costOf"];
  container:HTMLElement;onClose:()=>void;onSave:Props["onSave"]
}) {
  const item=editor?.item
  const editingId=editor?.duplicate?null:item?.id??null
  const suggestions=[...new Set(rows.map(row=>row.cat).filter(Boolean))]
  const currentUnit=normalizeUnit(item?.unit)||"ud"
  const options=units.some(([key])=>key===currentUnit)
    ? units : [...units,[currentUnit,currentUnit,"Unidad actual"] as Unit]
  function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    const value=(key:string)=>String(fields.get(key)??"")
    const amount=(key:string)=>value(key)===""?null:Number(value(key))
    const changes:Change={
      code:value("code"),name:value("name"),cat:value("cat"),itemType:value("itemType"),unit:value("unit"),
      price:amount("price"),cost:amount("cost"),desc:value("desc"),notes:value("notes"),
      labor:amount("labor"),materials:amount("materials"),equipment:amount("equipment"),
    }
    if(onSave(editingId,changes,item))onClose()
  }
  return <Sheet open={editor!==null} onOpenChange={open=>{if(!open)onClose()}}>
    <SheetContent side="right" container={container} showCloseButton={false} className="catalog-edit-sheet">
      <SheetHeader>
        <SheetTitle>{editor?.duplicate?"Duplicar partida":item?"Editar partida":"Nueva partida"}</SheetTitle>
        <SheetDescription>Los cambios se aplican al guardar la partida.</SheetDescription>
      </SheetHeader>
      {editor&&<form key={String(item?.id??"new")} onSubmit={save} className="flex min-h-0 flex-1 flex-col">
        <div className="grid gap-3 overflow-y-auto p-4">
          <label className="grid gap-1 text-sm">Código<Input name="code" required={editingId==null} defaultValue={editor.duplicate?"":item?.code} /></label>
          <label className="grid gap-1 text-sm">Nombre de la partida<Input name="name" required defaultValue={item?.name} /></label>
          <label className="grid gap-1 text-sm">Capítulo<Input name="cat" required list="catalog-chapter-options" defaultValue={item?.cat} /></label>
          <datalist id="catalog-chapter-options">{suggestions.map(value=><option key={value} value={value} />)}</datalist>
          <div className="grid min-w-0 grid-cols-2 gap-3">
            <label className="grid min-w-0 gap-1 text-sm">Tipo<Input name="itemType" required defaultValue={item?typeOf(item):""} /></label>
            <div className="grid min-w-0 gap-1 text-sm">
              <span id="catalog-unit-label">Unidad</span>
              <Select name="unit" required defaultValue={currentUnit}>
                <SelectTrigger aria-labelledby="catalog-unit-label" className="w-full min-w-0">
                  <SelectValue>{(value:string)=>options.find(([key])=>key===value)?.[1]||value}</SelectValue>
                </SelectTrigger>
                <SelectContent container={container} alignItemWithTrigger={false} className="min-w-max">
                  {options.map(([value,symbol,label])=><SelectItem key={value} value={value}>{symbol} — {label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <label className="grid gap-1 text-sm">Descripción breve<Textarea name="desc" defaultValue={item?.desc} /></label>
          <label className="grid gap-1 text-sm">Precio de coste (€)<Input name="cost" type="number" min="0" step="any" defaultValue={(item?costOf(item):null)??""} aria-describedby="catalog-cost-help" /></label>
          <p id="catalog-cost-help" className="text-xs text-muted-foreground">Cuando hay desglose, el coste es la suma de sus importes.</p>
          {breakdown.map(([key,label])=><label key={key} className="grid gap-1 text-sm">{label}
            <Input name={key} type="number" min="0" step="any" defaultValue={item?.costBreakdown?.[key]??""} />
          </label>)}
          <label className="grid gap-1 text-sm">Precio de venta sin IVA (€)<Input name="price" type="number" min="0" step="any" defaultValue={item?.price??""} placeholder="Pendiente de definir" /></label>
          <label className="grid gap-1 text-sm">Notas y observaciones<Textarea name="notes" defaultValue={item?.notes??""} /></label>
        </div>
        <SheetFooter className="flex-row justify-end">
          <SheetClose render={<Button type="button" variant="outline" />}>Cancelar</SheetClose>
          <Button type="submit">Guardar partida</Button>
        </SheetFooter>
      </form>}
    </SheetContent>
  </Sheet>
}

export function ServiceCatalog({rows,units,normalizeUnit,costOf,canEdit,currency,onSave,onArchive,container}:Props) {
  const mobile=useSyncExternalStore(subscribeCompact,compact,()=>false)
  const [search,setSearch]=useState("")
  const [query,setQuery]=useState(seed)
  const [expanded,setExpanded]=useState<ExpandedState>({})
  const [selection,setSelection]=useState<RowSelectionState>({})
  const [editor,setEditor]=useState<Editor|null>(null)
  const [priceEdit,setPriceEdit]=useState<Item|null>(null)
  const priceValue=useRef("")
  const [message,setMessage]=useState("")
  const unitLabel=(value?:string)=>units.find(([key])=>key===normalizeUnit(value))?.[1]||value||"—"
  const activeFilters=useMemo(()=>flattenFilterConditions(query).filter(rule=>rule.values.some(value=>value!=null&&value!=="")).length,[query])
  const filtered=useMemo(()=>{
    const tokens=normalize(search).trim().split(/\s+/).filter(Boolean)
    return rows.filter(item=>
      tokens.every(token=>normalize([item.code,item.name,item.desc].join(" ")).includes(token)) &&
      matches(item,query)!==false)
  },[rows,search,query])
  const chapters=useMemo(()=>{
    const groups=new Map<string,Node>()
    for(const item of filtered){
      const chapter=item.cat||"Sin capítulo"
      let group=groups.get(chapter)
      if(!group){
        group={id:"chapter:"+chapter,code:item.chapterCode||"",name:chapter,children:[]}
        groups.set(chapter,group)
      }
      group.children?.push({id:itemKey(item),code:item.code||"",name:item.name,item})
    }
    const ready=[...groups.values()].sort((a,b)=>
      (a.children?.[0]?.item?.chapterOrder??Infinity)-(b.children?.[0]?.item?.chapterOrder??Infinity)
      || a.name.localeCompare(b.name,"es"))
    const compareCode=new Intl.Collator("es",{numeric:true})
    for(const chapter of ready)chapter.children?.sort((a,b)=>compareCode.compare(a.code,b.code)||a.name.localeCompare(b.name,"es"))
    return ready
  },[filtered])
  const fields=useMemo<FilterField[]>(()=>filterKeys.map(key=>({
    id:key,label:filterLabels[key],type:"select",defaultOperator:"is_any_of",
    operators:[{value:"is_any_of",label:"es cualquiera de"}],
    options:(key==="review"?["pending","ready"]:[...new Set(rows.map(item=>valueOf(item,key)))].filter(Boolean).sort()).map(value=>({
      value,label:key==="review"?(value==="pending"?"Por revisar":"Sin revisión pendiente"):key==="unit"?unitLabel(value):value,
    })),
    data:{advancedStatic:true},
  })),[rows,units])
  const tableExpanded=useMemo(()=>expanded!==true&&(search.trim()||activeFilters)
    ? {...Object.fromEntries(chapters.map(chapter=>[chapter.id,true])),...expanded}
    : expanded,[search,activeFilters,chapters,expanded])
  const format=useMemo(()=>{
    const amounts=new Map<string,Intl.NumberFormat>()
    return (value:number|null|undefined,item:Item)=>{
      if(value==null)return "—"
      const code=item.currency||currency
      let formatter=amounts.get(code)
      if(!formatter){formatter=new Intl.NumberFormat("es-ES",{style:"currency",currency:code});amounts.set(code,formatter)}
      return formatter.format(value)
    }
  },[currency])
  const visibleSelected=filtered.filter(item=>selection[itemKey(item)]&&item.code)
  const open=(node:Node)=>tableExpanded===true||!!tableExpanded[node.id]
  function toggle(node:Node){
    const next=tableExpanded===true?{}:tableExpanded
    setExpanded({...next,[node.id]:!open(node)})
  }
  function changeSearch(value:string){setExpanded({});setSearch(value)}
  function reset(){
    setExpanded({});setSearch("");setQuery(seed)
  }
  async function copyCodes(){
    try{
      await navigator.clipboard.writeText(visibleSelected.map(item=>item.code).join("\n"))
      setMessage(visibleSelected.length+" códigos copiados")
    }catch{setMessage("El navegador no ha permitido copiar los códigos")}
  }
  function actions(item:Item){
    return <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={"Acciones de "+(item.code||item.name)} />}>
        <EllipsisIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={()=>setEditor({item})}>Editar partida</DropdownMenuItem>
        <DropdownMenuItem onClick={()=>{priceValue.current=String(item.price??"");setPriceEdit(item);setMessage("")}}>Editar precio de venta</DropdownMenuItem>
        <DropdownMenuItem onClick={()=>setEditor({item,duplicate:true})}>Duplicar partida</DropdownMenuItem>
        <DropdownMenuItem onClick={()=>onArchive(item.id)}>Archivar partida</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  }
  function sale(item:Item){
    if(priceEdit?.id===item.id) return <Input type="number" min="0" step="any" aria-label={"Precio de venta de "+item.code}
      defaultValue={priceValue.current} onChange={event=>{priceValue.current=event.currentTarget.validity.badInput?"invalid":event.currentTarget.value}} />
    return <span className="tabular-nums">{item.price==null||item.priceStatus==="revisar"?"Pendiente de definir":format(item.price,item)}</span>
  }
  function cost(item:Item){
    return <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
      <span>{format(costOf(item),item)}</span>{review(item)&&<Badge variant="warning-light">Por revisar</Badge>}
    </div>
  }
  const columns=useMemo<ColumnDef<DataGridFeatures,Node>[]>(()=>[
    {id:"select",header:()=> <span className="sr-only">Seleccionar partida</span>,size:42,
      cell:({row})=>row.original.item?<DataGridTableRowSelect row={row} />:null},
    {id:"code",header:"Código",size:116,cell:({row})=><div className="flex items-center gap-1 tabular-nums">
      <DataGridTableRowExpand row={row} indent={12} /><span>{row.original.code||"—"}</span>
    </div>},
    {id:"name",header:"Nombre",size:320,cell:({row})=>row.original.item
      ? <span className="wrap-anywhere">{row.original.name}</span>
      : <div data-catalog-chapter className="flex min-w-0 items-center gap-2 font-semibold">
        <FolderIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="wrap-anywhere">{row.original.name}</span>
        <Badge variant="secondary">{row.original.children?.length}</Badge>
      </div>,
      meta:{expandedContent:node=>node.item?<CatalogDetails item={node.item} format={format} />:null}},
    {id:"unit",header:"Unidad",size:70,cell:({row})=>row.original.item?unitLabel(row.original.item.unit):null},
    {id:"cost",header:"Precio de coste",size:143,cell:({row})=>row.original.item?cost(row.original.item):null},
    {id:"price",header:"Precio de venta sin IVA",size:169,cell:({row})=>row.original.item?sale(row.original.item):null},
    {id:"actions",header:"Acciones",size:76,cell:({row})=>canEdit&&row.original.item?actions(row.original.item):null},
  ],[canEdit,format,onArchive,priceEdit,units,normalizeUnit,costOf])
  const table=useTable({
    features:dataGridFeatures,data:chapters,columns,manualPagination:true,
    getRowId:node=>node.id,getSubRows:node=>node.children,getRowCanExpand:()=>true,
    state:{expanded:tableExpanded,rowSelection:selection},onExpandedChange:setExpanded,
    enableRowSelection:row=>!!row.original.item,enableSubRowSelection:false,onRowSelectionChange:setSelection,
  })
  function savePrice(){
    if(!priceEdit)return
    const next=priceValue.current===""?null:Number(priceValue.current)
    if(next!==null&&(!Number.isFinite(next)||next<0)){
      setMessage("Introduce un precio válido");return
    }
    if(onSave(priceEdit.id,{price:next},priceEdit)){setPriceEdit(null);setMessage("Precio guardado")}
  }
  return <CalendarPortal.Provider value={container}>
    <DataGrid table={table} recordCount={filtered.length} emptyMessage="No hay partidas con estos filtros."
      i18n={{labels:{selectRow:"Seleccionar partida",expandRow:"Expandir fila",collapseRow:"Contraer fila"}}}
      tableLayout={{dense:true,headerSticky:true,rowBorder:true,cellBorder:true}}
      tableClassNames={{bodyRow:"catalog-grid-row",edgeCell:"first:ps-3 last:pe-3"}}>
      <Frame className="service-catalog-frame gap-3">
        <FrameHeader className="flex-col items-start gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div><FrameTitle>Catálogo de Servicios</FrameTitle>
            <FrameDescription>{chapters.length} capítulos · {filtered.length} de {rows.length} partidas</FrameDescription>
          </div>
          {canEdit&&<Button onClick={()=>setEditor({item:null})}><PlusIcon aria-hidden="true" />Nueva partida</Button>}
        </FrameHeader>
        <div className="catalog-grid-toolbar flex min-w-0 flex-wrap items-center gap-2 px-2">
          <InputGroup className="min-w-0 flex-1">
            <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
            <InputGroupInput type="search" value={search} onChange={event=>changeSearch(event.currentTarget.value)}
              placeholder="Código, nombre o descripción…" aria-label="Buscar en el catálogo" />
          </InputGroup>
          <Filters variant="advanced" advancedMode="popover" advancedAlign="end" query={query}
            onQueryChange={next=>{setQuery(next);setExpanded({})}} fields={fields} labels={{
              advancedFilter:"Filtros",showRecords:"Mostrar partidas",selectPlaceholder:"Seleccionar…",
              searchOptions:"Buscar…",where:"Donde",and:"Y",or:"O",clear:"Borrar",apply:"Aplicar",
            }} className="catalog-filters-panel w-[28rem] [--filter-field-width:8rem] [--filter-operator-width:10rem] [&_[data-slot=filters-advanced-footer]]:hidden" />
          <Button variant="ghost" onClick={reset} disabled={!search&&query===seed}>Restablecer</Button>
        </div>
        <FramePanel className="catalog-grid-panel bg-card p-0! shadow-none!">
          {mobile? <ul className="catalog-mobile-list grid gap-2 p-2" role="list">
            {chapters.map(chapter=><li key={chapter.id}>
              <Card size="sm" className="gap-0 p-0">
                <Button variant="ghost" className="h-auto min-h-11 w-full justify-start whitespace-normal text-start" aria-expanded={open(chapter)} onClick={()=>toggle(chapter)}>
                  <ChevronRightIcon className={open(chapter)?"rotate-90":""} aria-hidden="true" />
                  <span className="min-w-0 flex-1 wrap-anywhere">{chapter.name}</span>
                  <Badge variant="secondary">{chapter.children?.length}</Badge>
                </Button>
                {open(chapter)&&<CardContent className="grid gap-2 border-t p-2">
                  {chapter.children?.map(node=>{const item=node.item!;return <article key={node.id} className="grid min-w-0 gap-2 rounded-lg border p-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <Checkbox aria-label={"Seleccionar "+node.code} checked={!!selection[node.id]}
                        onCheckedChange={checked=>setSelection(previous=>{
                          const next={...previous}
                          if(checked)next[node.id]=true
                          else delete next[node.id]
                          return next
                        })} />
                      <div className="min-w-0 flex-1"><small className="text-muted-foreground">{node.code}</small><h3 className="wrap-anywhere text-sm font-medium">{node.name}</h3></div>
                      {canEdit&&actions(item)}
                    </div>
                    <span className="text-sm text-muted-foreground">Unidad · {unitLabel(item.unit)}</span>
                    <dl className="grid grid-cols-2 gap-2 text-sm">
                      <div><dt className="text-muted-foreground">Precio de coste</dt><dd>{cost(item)}</dd></div>
                      <div><dt className="text-muted-foreground">Precio de venta sin IVA</dt><dd>{sale(item)}</dd></div>
                    </dl>
                    <Button variant="outline" className="min-h-11" aria-expanded={open(node)} onClick={()=>toggle(node)}>Detalle</Button>
                    {open(node)&&<CatalogDetails item={item} format={format} />}
                  </article>})}
                </CardContent>}
              </Card>
            </li>)}
            {!chapters.length&&<li className="p-3 text-sm text-muted-foreground">No hay partidas con estos filtros.</li>}
          </ul> : <DataGridContainer className="catalog-scroll-container">
            <DataGridScrollArea><DataGridTable /></DataGridScrollArea>
          </DataGridContainer>}
        </FramePanel>
        {(visibleSelected.length>0||priceEdit||message)&&<FrameFooter className="catalog-grid-footer flex-wrap items-center gap-2">
          {visibleSelected.length>0&&<>
            <span className="text-sm">{visibleSelected.length} seleccionadas</span>
            <Button variant="outline" onClick={copyCodes}><CopyIcon aria-hidden="true" />Copiar códigos</Button>
            <Button variant="ghost" onClick={()=>setSelection({})}>Limpiar selección</Button>
          </>}
          {priceEdit&&<>
            <span className="text-sm">Precio de venta de {priceEdit.code||priceEdit.name}</span>
            <Button onClick={savePrice}>Guardar precio</Button>
            <Button variant="ghost" onClick={()=>setPriceEdit(null)}>Descartar</Button>
          </>}
          {message&&<span role="status" className="text-sm text-muted-foreground">{message}</span>}
        </FrameFooter>}
      </Frame>
    </DataGrid>
    <EditSheet editor={editor} rows={rows} units={units} normalizeUnit={normalizeUnit} costOf={costOf}
      container={container} onClose={()=>setEditor(null)} onSave={onSave} />
  </CalendarPortal.Provider>
}
