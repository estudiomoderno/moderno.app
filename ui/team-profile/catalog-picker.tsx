"use client"

import {useEffect,useMemo,useRef,useState,useSyncExternalStore,type FormEvent} from "react"
import {type ColumnDef,type ExpandedState,type PaginationState,type RowSelectionState,useTable} from "@tanstack/react-table"
import {ChevronRightIcon,FolderIcon,ListFilterIcon,SearchIcon} from "lucide-react"
import {Badge} from "./vendor/reui/badge"
import {Button} from "./vendor/reui/button"
import {Checkbox} from "./vendor/reui/checkbox"
import {Dialog,DialogClose,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from "./vendor/reui/dialog"
import {Frame,FramePanel} from "./vendor/reui/frame"
import {Input} from "./vendor/reui/input"
import {InputGroup,InputGroupAddon,InputGroupInput} from "./vendor/reui/input-group"
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from "./vendor/reui/select"
import {DataGrid,DataGridContainer,dataGridFeatures,type DataGridFeatures} from "./vendor/reui/data-grid/data-grid"
import {DataGridPagination} from "./vendor/reui/data-grid/data-grid-pagination"
import {DataGridScrollArea} from "./vendor/reui/data-grid/data-grid-scroll-area"
import {DataGridTable,DataGridTableRowExpand,DataGridTableRowSelect} from "./vendor/reui/data-grid/data-grid-table"
import {Filters} from "./vendor/reui/filters/filters"
import {createFilterQuery,createFilterRule,flattenFilterConditions,isFilterRule} from "./vendor/reui/filters/filters-query"
import {type FilterField,type FilterNode} from "./vendor/reui/filters/filters-types"
import {CalendarPortal} from "./calendar-ui/portal"
import {catalogChapterCounts,catalogGroups,catalogItemId as itemId,catalogRowSelection,itemChapters,updateCatalogSelection,type CatalogNode,type SharedChapters} from "./catalog-chapters"

type Variant={code:string;name:string;desc?:string;price?:number|null}
type Item={
 id:string|number;code?:string;name:string;cat?:string;subcat?:string;tipo?:string;itemType?:string;unit?:string;
 desc?:string;notes?:string|null;currency?:string;priceStatus?:string;variants?:Variant[];
 costBreakdown?:{labor?:number|null;materials?:number|null;equipment?:number|null};
}
type Choice={id:Item["id"];variantCode?:string;unitPrice?:number}
type Existing={id?:Item["id"];code?:string;variantCode?:string}
type Node=CatalogNode<Item>
type Props={
 rows:Item[];sharedChapters?:SharedChapters;existing:Existing[];currency:string;container:HTMLElement;invoice:boolean;
 displayUnit:(unit?:string)=>string;saleOf:(item:Item,variantCode?:string)=>number|null;
 cleanNotes:(notes?:string|null)=>string|null;onClose:()=>void;onAdd:(choices:Choice[])=>string|null;
}

const compactQuery="(max-width: 900px)"
const isCompact=()=>matchMedia(compactQuery).matches
function subscribeCompact(update:()=>void){
 const media=matchMedia(compactQuery)
 media.addEventListener("change",update)
 return ()=>media.removeEventListener("change",update)
}
const typeOf=(item:Item)=>item.itemType||item.tipo||"Servicio"
const normalize=(value:unknown)=>String(value??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase()
const filterLabels={chapter:"Capítulo",type:"Tipo"} as const
const fieldNames=["chapter","type"] as const
const defaultFilters=createFilterQuery(fieldNames.map(id=>createFilterRule({id,path:[id],operator:"is_any_of"})),"and")
const chapterPageSizes=[10,25,50,100]

function filterMatches(item:Item,chapter:string,node:FilterNode):boolean|null{
 if(isFilterRule(node)){
  const values=(Array.isArray(node.value)?node.value:[node.value]).filter(Boolean)
  if(!values.length)return null
  const matches=values.includes(node.path[0]==="chapter"?chapter:typeOf(item))
  return node.negated?!matches:matches
 }
 const matches=node.rules.map(rule=>filterMatches(item,chapter,rule)).filter(value=>value!==null)
 return matches.length?(node.combinator==="or"?matches.some(Boolean):matches.every(Boolean)):null
}

export function CatalogPicker({rows,sharedChapters,existing,currency,container,invoice,displayUnit,saleOf,cleanNotes,onAdd,onClose}:Props){
 const mobile=useSyncExternalStore(subscribeCompact,isCompact,()=>false)
 const [open,setOpen]=useState(true)
 const [keyword,setKeyword]=useState("")
 const [filters,setFilters]=useState(defaultFilters)
 const catalogPageSize=useMemo(()=>Math.max(50,new Set(rows.flatMap(item=>itemChapters(item,sharedChapters))).size),[rows,sharedChapters])
 const [pagination,setPagination]=useState<PaginationState>({pageIndex:0,pageSize:catalogPageSize})
 const [expanded,setExpanded]=useState<ExpandedState>({})
 const [rowSelection,setRowSelection]=useState<RowSelectionState>({})
 const [variants,setVariants]=useState<Record<string,string>>({})
 const [prices,setPrices]=useState<Record<string,string>>({})
 const [review,setReview]=useState(false)
 const [error,setError]=useState("")
 const [submitted,setSubmitted]=useState(false)
 const main=useRef<HTMLDivElement>(null)
 const search=useRef<HTMLInputElement>(null)
 const firstPending=useRef<HTMLInputElement>(null)
 const afterReview=useRef(false)
 const activeFilters=useMemo(()=>flattenFilterConditions(filters).filter(rule=>rule.values.some(Boolean)),[filters])
 const {groups,matchingRows:matches}=useMemo(()=>{
  const tokens=normalize(keyword).split(/\s+/).filter(Boolean)
  const searchHits=tokens.length?new Set(rows.filter(item=>{
   const field=normalize([item.code,item.name,item.desc,item.subcat].join(" "))
   return tokens.every(token=>field.includes(token))
  })):null
  return catalogGroups(rows,sharedChapters,(item,chapter)=>
   (!searchHits||searchHits.has(item))&&filterMatches(item,chapter,filters)!==false,
   Boolean(searchHits)&&!activeFilters.some(rule=>rule.field==="chapter"))
 },[keyword,rows,sharedChapters,filters,activeFilters])
 const pageGroups=useMemo(()=>groups.slice(pagination.pageIndex*pagination.pageSize,(pagination.pageIndex+1)*pagination.pageSize),[groups,pagination])
 const pageSizes=[...new Set([...chapterPageSizes,catalogPageSize])].sort((a,b)=>a-b)
 const filterCount=activeFilters.length
 const filterAnnouncement=filterCount===0?"Sin filtros activos":filterCount===1?"1 filtro activo":filterCount+" filtros activos"
 const fields=useMemo<FilterField[]>(()=>fieldNames.map(id=>({
  id,label:filterLabels[id],type:"select",defaultOperator:"is_any_of",
  operators:[{value:"is_any_of",label:"es cualquiera de"}],
  options:[...new Set(rows.flatMap(item=>id==="chapter"?itemChapters(item,sharedChapters):typeOf(item)))].sort((a,b)=>a.localeCompare(b,"es",{numeric:true}))
   .map(value=>({value,label:value})),data:{advancedStatic:true},
 })),[rows,sharedChapters])
 const recordKeys=useMemo(()=>({
  ids:new Set(existing.filter(line=>line.id!=null).map(line=>JSON.stringify([String(line.id),line.variantCode||""]))),
  codes:new Set(existing.filter(line=>line.id==null&&line.code).map(line=>normalize(line.code))),
 }),[existing])
 const variantOf=(item:Item)=>item.variants?.find(variant=>variant.code===variants[itemId(item)])
 const alreadyAdded=(item:Item)=>recordKeys.ids.has(JSON.stringify([String(item.id),variants[itemId(item)]||""]))
  || recordKeys.codes.has(normalize(variantOf(item)?.code||item.code))
 const sale=(item:Item)=>saleOf(item,variants[itemId(item)])
 const selected=rows.filter(item=>rowSelection[itemId(item)])
 const pending=selected.filter(item=>sale(item)===null)
 const isExpanded=(id:string)=>expanded===true||!!expanded[id]
 const canSelectPage=[...new Map(pageGroups.flatMap(group=>isExpanded(group.id)?(group.children||[]).map(node=>node.item!):[])
  .map(item=>[itemId(item),item] as const)).values()].filter(item=>!alreadyAdded(item))
 const selectedPage=canSelectPage.filter(item=>rowSelection[itemId(item)]).length
 const allPageSelected=canSelectPage.length>0&&selectedPage===canSelectPage.length
 const tableRows=useMemo(()=>pageGroups.flatMap(group=>group.children||[]),[pageGroups])
 const tableSelection=useMemo(()=>catalogRowSelection(tableRows,rowSelection),[tableRows,rowSelection])
 const format=useMemo(()=>{
  const formatters=new Map<string,Intl.NumberFormat>()
  return (item:Item,value:number)=>{
   const currencyCode=item.currency||currency
   if(!formatters.has(currencyCode))formatters.set(currencyCode,new Intl.NumberFormat("es-ES",{style:"currency",currency:currencyCode}))
   return formatters.get(currencyCode)!.format(value)
  }
 },[currency])
 function resetPage(){
  setPagination(prior=>({...prior,pageIndex:0}))
  if(main.current)jumpToStart()
 }
 function jumpToStart(){
  const viewport=main.current?.querySelector("[data-slot=scroll-area-viewport]")||main.current
  viewport?.scrollTo({top:0})
 }
 useEffect(jumpToStart,[pagination.pageIndex,pagination.pageSize,review])
 useEffect(()=>{
  if(review)firstPending.current?.focus()
  else if(afterReview.current)search.current?.focus()
  afterReview.current=review
 },[review])
 function clearFilters(){setKeyword("");setFilters(defaultFilters);resetPage()}
 function selectPage(checked:boolean){
  setRowSelection(previous=>{
   const next={...previous}
   for(const item of canSelectPage){
    if(checked)next[itemId(item)]=true
    else delete next[itemId(item)]
   }
   return next
  })
 }
 function pageCheckbox(){
  return <Checkbox checked={allPageSelected} indeterminate={selectedPage>0&&!allPageSelected}
   disabled={!canSelectPage.length} onCheckedChange={selectPage} aria-label="Seleccionar partidas visibles" />
 }
 function sharedCount(group:Node){
  const count=catalogChapterCounts(group)
  return count.shared>0?<Badge variant="secondary">{count.label}</Badge>:null
 }
 function changeVariant(item:Item,value:string){
  const id=itemId(item)
  setVariants(prior=>({...prior,[id]:value==="principal"?"":value}))
  setPrices(prior=>({...prior,[id]:""}))
  const variant=item.variants?.find(entry=>entry.code===value)
  if(recordKeys.ids.has(JSON.stringify([String(item.id),variant?.code||""]))||recordKeys.codes.has(normalize(variant?.code||item.code))){
   setRowSelection(prior=>{const next={...prior};delete next[id];return next})
  }
 }
 function itemDetails(item:Item){
  const variant=variantOf(item), notes=cleanNotes(item.notes)
  const breakdown=[["Mano de obra",item.costBreakdown?.labor],["Materiales",item.costBreakdown?.materials],
   ["Maquinaria y medios auxiliares",item.costBreakdown?.equipment]] as const
  return <div data-picker-detail className="grid gap-3 bg-muted/40 p-3 text-sm">
   {Boolean(item.variants?.length)&&<div className="flex flex-wrap items-center gap-2">
    <Select value={variant?.code||"principal"} onValueChange={value=>{if(value)changeVariant(item,value)}}>
     <SelectTrigger aria-label="Alcance de la partida" className="max-w-full"><SelectValue /></SelectTrigger>
     <SelectContent container={container} alignItemWithTrigger={false}>
      <SelectItem value="principal">Alcance principal</SelectItem>
      {item.variants?.map(entry=><SelectItem key={entry.code} value={entry.code}>{entry.code} · {entry.name}</SelectItem>)}
     </SelectContent>
    </Select>
   </div>}
   <div><h3 className="font-medium">Descripción breve</h3>
    <p className="whitespace-pre-wrap wrap-anywhere text-muted-foreground">{variant?.desc||item.desc||"Sin descripción registrada"}</p>
   </div>
   <p className="text-muted-foreground">{typeOf(item)} · {displayUnit(item.unit)}</p>
   {breakdown.some(([,amount])=>amount!=null)&&<dl className="grid gap-2 sm:grid-cols-3">
    {breakdown.filter(([,amount])=>amount!=null).map(([label,amount])=><div key={label}>
     <dt className="text-muted-foreground">{label}</dt><dd className="tabular-nums">{format(item,amount!)}</dd>
    </div>)}
   </dl>}
   {notes&&<div><h3 className="font-medium">Notas y observaciones</h3><p className="whitespace-pre-wrap wrap-anywhere text-muted-foreground">{notes}</p></div>}
  </div>
 }
 function priceLabel(item:Item){
  if(alreadyAdded(item))return <span className="text-muted-foreground">Ya añadida</span>
  const value=sale(item)
  return value===null?<span className="text-muted-foreground">Pendiente de definir</span>:<span className="tabular-nums">{format(item,value)}</span>
 }
 const columns:ColumnDef<DataGridFeatures,Node>[]=[
  {id:"select",size:46,header:pageCheckbox,cell:({row})=>row.original.item&&row.getCanSelect()?<DataGridTableRowSelect row={row} />:null},
  {id:"code",size:104,header:"Código",cell:({row})=>row.original.item
   ?<span className="tabular-nums">{variantOf(row.original.item)?.code||row.original.item.code||"—"}</span>
   :<DataGridTableRowExpand row={row} indent={0} />},
  {id:"name",header:"Nombre de la partida",size:320,cell:({row})=>row.original.item
   ?<div className="wrap-anywhere"><span className="font-medium">{variantOf(row.original.item)?.name||row.original.name}</span>
     {row.original.item.subcat&&<span className="block text-xs text-muted-foreground">{row.original.item.subcat}</span>}</div>
   :<div data-picker-chapter className="flex min-w-0 items-center gap-2 font-semibold"><FolderIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /><span className="wrap-anywhere">{row.original.name}</span>{sharedCount(row.original)}</div>,
   meta:{expandedContent:node=>node.item?itemDetails(node.item):null}},
  {id:"unit",header:"Unidad",size:74,cell:({row})=>row.original.item?displayUnit(row.original.item.unit):null},
  {id:"sale",header:"Precio de venta sin IVA",size:170,cell:({row})=>row.original.item?priceLabel(row.original.item):null},
  {id:"detail",header:"Detalle",size:66,cell:({row})=>row.original.item?<DataGridTableRowExpand row={row} indent={0} />:null},
 ]
 const table=useTable({
  features:dataGridFeatures,data:pageGroups,columns,manualPagination:true,rowCount:groups.length,
  getRowId:node=>node.id,getSubRows:node=>node.children,getRowCanExpand:()=>true,
  state:{expanded,rowSelection:tableSelection,pagination},onExpandedChange:setExpanded,
  onPaginationChange:setPagination,onRowSelectionChange:updater=>setRowSelection(previous=>updateCatalogSelection(tableRows,previous,updater)),
  enableRowSelection:row=>!!row.original.item&&!alreadyAdded(row.original.item),enableSubRowSelection:false,
 })
 function toggle(id:string){table.getRow(id).toggleExpanded()}
 function add(event:FormEvent){
  event.preventDefault()
  if(submitted||!selected.length)return
  setError("")
  if(pending.length&&!review){setReview(true);return}
  const choices:Choice[]=selected.map(item=>{
   const id=itemId(item)
   return {id:item.id,variantCode:variants[id]||undefined,unitPrice:sale(item)===null?Number(prices[id]):undefined}
  })
  if(pending.some(item=>{
   const raw=prices[itemId(item)],amount=Number(raw)
   return !raw?.trim()||!Number.isFinite(amount)||amount<0||(item.priceStatus==="revisar"&&amount===0)
  })){
   setError("Completa los precios de venta pendientes antes de añadir las partidas.");return
  }
  const result=onAdd(choices)
  if(result){setError(result);return}
  setSubmitted(true)
 }
 return <CalendarPortal.Provider value={container}>
  <Dialog open={open} onOpenChange={setOpen} onOpenChangeComplete={visible=>{if(!visible)onClose()}}>
   <DialogContent container={container} initialFocus={search} className="catalog-picker-dialog flex min-h-0 flex-col gap-0 overflow-hidden p-0">
    <DialogHeader className="catalog-picker-header sticky top-0 z-10 shrink-0 border-b bg-background px-6 py-4">
     <DialogTitle>Añadir del catálogo</DialogTitle>
     <DialogDescription>{review
      ? "Define los precios de venta pendientes para "+(invoice?"esta factura.":"este presupuesto.")
      : "Selecciona las partidas que quieres incorporar "+(invoice?"a la factura.":"al presupuesto.")}</DialogDescription>
     {!review&&<div className="flex min-w-0 flex-wrap items-center gap-2">
      <InputGroup className="min-w-0 flex-1">
       <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
       <InputGroupInput ref={search} type="search" aria-label="Buscar en el catálogo" placeholder="Código, nombre, grupo o descripción…"
        value={keyword} onChange={event=>{setKeyword(event.currentTarget.value);resetPage()}} />
      </InputGroup>
      <Filters variant="advanced" advancedMode="popover" advancedAlign="end" query={filters} onQueryChange={next=>{setFilters(next);resetPage()}}
       trigger={<Button variant="outline" aria-label={filterCount?"Filtros, "+filterAnnouncement:"Filtros"}>
        <ListFilterIcon aria-hidden="true" />Filtros
        {filterCount>0&&<span aria-hidden="true" className="bg-muted text-muted-foreground rounded-sm px-1.5 text-xs tabular-nums">{filterCount}</span>}
       </Button>}
       fields={fields} labels={{advancedFilter:"Filtros",showRecords:"Mostrar partidas",selectPlaceholder:"Seleccionar…",
        searchOptions:"Buscar…",where:"Donde",and:"Y",or:"O",clear:"Borrar",apply:"Aplicar",countAnnouncement:()=>filterAnnouncement}}
       className="catalog-filters-panel w-[28rem] [--filter-field-width:8rem] [--filter-operator-width:10rem] [&_[data-slot=filters-advanced-footer]]:hidden" />
      {(activeFilters.length>0||keyword)&&<Button variant="ghost" onClick={clearFilters}>Limpiar filtros</Button>}
     </div>}
     {!review&&activeFilters.length>0&&<p className="max-h-12 overflow-y-auto wrap-anywhere text-xs text-muted-foreground">
      {activeFilters.map(rule=>filterLabels[rule.field as keyof typeof filterLabels]+" · "+rule.values.filter(Boolean).join(", ")).join(" / ")}
     </p>}
    </DialogHeader>
    <DataGrid table={table} recordCount={groups.length} emptyMessage="No hay partidas con estos filtros."
     i18n={{labels:{selectAll:"Seleccionar partidas visibles",selectRow:"Seleccionar partida",expandRow:"Ver detalle",collapseRow:"Ocultar detalle",goToPage:page=>"Ir a la página "+page}}}
     tableLayout={{headerSticky:true,rowBorder:true,cellBorder:true,dense:true}}
     tableClassNames={{bodyRow:"catalog-picker-row",edgeCell:"first:ps-3 last:pe-3"}}>
     <div ref={main} className="catalog-picker-body min-h-0 min-w-0 flex-1 px-6">
      {review?<form id="catalog-pending-prices" onSubmit={add} className="grid gap-3 py-3">
       <Frame><FramePanel className="grid gap-3">
        {pending.map((item,index)=><label key={itemId(item)} className="grid min-w-0 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
         <span className="min-w-0"><span className="block wrap-anywhere font-medium">{variantOf(item)?.code||item.code} · {variantOf(item)?.name||item.name}</span>
          <span className="text-xs text-muted-foreground">Precio de venta sin IVA · {displayUnit(item.unit)}</span></span>
         <Input type="number" min="0" step="any" inputMode="decimal" required
          aria-label={"Precio de venta de "+(variantOf(item)?.code||item.code||item.name)} ref={index===0?firstPending:undefined}
          value={prices[itemId(item)]||""} onChange={event=>{const value=event.currentTarget.value;setPrices(prior=>({...prior,[itemId(item)]:value}))}} />
        </label>)}
       </FramePanel></Frame>
      </form>:mobile?<div className="grid gap-3 py-3">
       {pageGroups.length>0&&<label className="flex items-center gap-2 text-sm">{pageCheckbox()}Seleccionar partidas visibles</label>}
       {pageGroups.map(group=><Frame key={group.id}>
        <Button variant="ghost" className="w-full justify-start whitespace-normal text-start" aria-expanded={isExpanded(group.id)} onClick={()=>toggle(group.id)}>
         <ChevronRightIcon className={isExpanded(group.id)?"rotate-90":""} aria-hidden="true" />{group.name}{sharedCount(group)}
        </Button>
        {isExpanded(group.id)&&<FramePanel className="grid gap-3">
         {group.children?.map(node=>{const item=node.item!, row=table.getRow(node.id);return <div key={node.id} className="grid gap-2 border-b pb-3 last:border-0 last:pb-0" data-picker-mobile-row>
          <div className="flex min-w-0 items-start gap-2">
           {row.getCanSelect()&&<DataGridTableRowSelect row={row} />}
           <div className="min-w-0 flex-1"><span className="text-xs text-muted-foreground">{variantOf(item)?.code||item.code}</span>
            <p className="wrap-anywhere font-medium">{variantOf(item)?.name||item.name}</p>
            {item.subcat&&<p className="wrap-anywhere text-xs text-muted-foreground">{item.subcat}</p>}</div>
           <Button variant="outline" size="sm" aria-expanded={isExpanded(node.id)} onClick={()=>toggle(node.id)}>Detalle</Button>
          </div>
          <p className="text-sm">{displayUnit(item.unit)} · {priceLabel(item)}</p>
          {isExpanded(node.id)&&itemDetails(item)}
         </div>})}
        </FramePanel>}
       </Frame>)}
       {!groups.length&&<p role="status" className="text-muted-foreground">No hay partidas con estos filtros.</p>}
      </div>:<DataGridContainer className="catalog-picker-grid my-3">
       <DataGridScrollArea><DataGridTable /></DataGridScrollArea>
      </DataGridContainer>}
     </div>
     <DialogFooter className="catalog-picker-footer mx-0 mb-0 shrink-0 rounded-none border-t bg-background px-6 py-4">
      {!review&&<DataGridPagination sizes={pageSizes} moreLimit={3}
       info={"{from}–{to} de {count} capítulos · "+matches.length+(matches.length===1?" partida":" partidas")} rowsPerPageLabel="Capítulos por página"
       previousPageLabel="Página anterior" nextPageLabel="Página siguiente" />}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
       <span role="status" className="text-sm text-muted-foreground">{selected.length} {selected.length===1?"partida seleccionada":"partidas seleccionadas"}</span>
       {error&&<p role="alert" className="basis-full text-sm text-destructive">{error}</p>}
       <div className="flex flex-wrap justify-end gap-2">
        {review?<Button variant="outline" type="button" onClick={()=>{setReview(false);setError("")}}>Volver al catálogo</Button>
         :<DialogClose render={<Button variant="outline" />}>Cancelar</DialogClose>}
        <Button disabled={!selected.length||submitted} type={review?"submit":"button"} form={review?"catalog-pending-prices":undefined}
         onClick={review?undefined:add}>{selected.length===1?"Añadir 1 partida":"Añadir "+selected.length+" partidas"}</Button>
       </div>
      </div>
     </DialogFooter>
    </DataGrid>
   </DialogContent>
  </Dialog>
 </CalendarPortal.Provider>
}
