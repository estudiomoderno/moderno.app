import { useEffect, useRef, useState, type RefObject } from "react"
import { cn } from "cn"
import { Columns3Icon, DownloadIcon, ListFilterIcon, PinOffIcon, SearchIcon, XIcon } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "./vendor/reui/avatar"
import { Badge } from "./vendor/reui/badge"
import { Button } from "./vendor/reui/button"
import { Cascader, CascaderContent, CascaderEmpty, CascaderList, CascaderPanel, CascaderStatus, CascaderTrigger } from "./vendor/reui/cascader/cascader"
import { CascaderItems } from "./vendor/reui/cascader/cascader-item"
import { CascaderBreadcrumb, CascaderInput, CascaderNav } from "./vendor/reui/cascader/cascader-nav"
import type { CascaderNode } from "./vendor/reui/cascader/cascader-types"
import { Filters } from "./vendor/reui/filters/filters"
import { countFilterRules, createFilterQuery } from "./vendor/reui/filters/filters-query"
import type { FilterField, FilterNode, FilterQuery } from "./vendor/reui/filters/filters-types"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "./vendor/reui/input-group"
import { Kbd } from "./vendor/reui/kbd"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./vendor/reui/select"

export type AgendaRow = {
  id: string; pinKey: string; avatar: string; num: string; name: string; fiscal: string; trade: string;
  type: string; phone: string; email: string; nif: string; city: string; country: string; workspace: string
}

export const EMPTY_QUERY = createFilterQuery()
export const TOOL_BUTTON = "max-sm:size-8 max-sm:p-0"
const TOOLBAR = "flex flex-wrap items-center gap-2 px-(--frame-panel-header-px) py-(--frame-panel-header-py) max-sm:gap-1.5"
export const spanishType = (value: string) => value === "Team" ? "Equipo" : value
const normalize = (value: unknown) => String(value ?? "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
const contactTypes = ["Cliente","Proveedor","Contratista","Técnico","Team"]
const filterFields: FilterField[] = [
  {id:"type",label:"Tipo de contacto",type:"select",options:contactTypes.map(value=>({value,label:spanishType(value)}))},
  ...[["name","Nombre"],["fiscal","Empresa"],["email","Correo electrónico"],["phone","Teléfono"],["nif","NIF/CIF"],
    ["num","ID"],["trade","Especialidad"],["city","Ciudad"],["country","País"]].map(([id,label])=>({id,label,type:"text"} as const)),
]
const operators = {
  contains:"contiene",not_contains:"no contiene",starts_with:"empieza por",ends_with:"acaba en",
  is:"es",is_not:"no es",is_any_of:"es alguno de",is_none_of:"no es ninguno de",empty:"está vacío",not_empty:"tiene valor",
}
const filterLabels = {
  addFilter:"Añadir filtro",addCondition:"Añadir filtro",addConditionGroup:"Añadir grupo",builderEmpty:"Sin filtros",
  builderEmptyHint:"Añade un filtro para acotar los contactos.",advancedFilter:"Filtros avanzados",showRecords:"Mostrar contactos",
  groupAll:"Todas las condiciones",groupAny:"Cualquiera de las condiciones",where:"Donde",and:"Y",or:"O",
  clearAll:"Limpiar filtros",clear:"Limpiar",apply:"Aplicar",back:"Volver",empty:"Sin resultados",
  searchFields:"Buscar campos…",searchOperators:"Buscar condiciones…",searchOptions:"Buscar…",
  selectPlaceholder:"Seleccionar…",valuePlaceholder:"Escribe un valor…",remove:"Quitar",filtersLabel:"Filtros",
  groupMenu:"Opciones del grupo",selectCondition:"Seleccionar condición",duplicate:"Duplicar",negate:"Negar",
  fieldsLabel:"Campos",removeGroup:"Quitar grupo",addToGroup:"Añadir filtro a este grupo",
}

const tests: Record<string,(actual: string,values: string[])=>boolean> = {
  contains:(a,[v])=>a.includes(v),not_contains:(a,[v])=>!a.includes(v),starts_with:(a,[v])=>a.startsWith(v),ends_with:(a,[v])=>a.endsWith(v),
  is:(a,[v])=>a===v,is_not:(a,[v])=>a!==v,is_any_of:(a,v)=>v.includes(a),is_none_of:(a,v)=>!v.includes(a),
  empty:a=>!a,not_empty:a=>!!a,
}
export function matchAgendaRule(row: AgendaRow,node: FilterNode): boolean | null {
  if(node.type==="group"){
    const votes=node.rules.map(rule=>matchAgendaRule(row,rule)).filter(vote=>vote!==null)
    if(!votes.length)return null
    return node.combinator==="and"?votes.every(Boolean):votes.some(Boolean)
  }
  const test=tests[node.operator]
  const field=node.path[0] as keyof AgendaRow
  if(!test||!filterFields.some(item=>item.id===field))return null
  const values=(Array.isArray(node.value)?node.value:[node.value]).map(normalize).filter(Boolean)
  if(!values.length&&node.operator!=="empty"&&node.operator!=="not_empty")return null
  return test(normalize(row[field]),values)!==Boolean(node.negated)
}

const palette = [
  "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
]
export function ContactAvatar({item}: {item: AgendaRow}) {
  const initials=item.name.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join("").toUpperCase()
  const color=Array.from(item.name).reduce((hash,char)=>(hash+(char.codePointAt(0)??0))%palette.length,0)
  return <Avatar aria-hidden="true" className="size-8">
    {item.avatar && <AvatarImage src={item.avatar} alt="" referrerPolicy="no-referrer" />}
    <AvatarFallback className={cn("text-xs font-medium",palette[color])}>{initials}</AvatarFallback>
  </Avatar>
}

const tones={
  Cliente:"warning-light",Proveedor:"info-light",Contratista:"destructive-light",Técnico:"focus-light",Team:"success-light",
} as const
export function ContactType({value}: {value:string}) {
  return <Badge variant={tones[value as keyof typeof tones]??"outline"}>{spanishType(value)||"—"}</Badge>
}
export function ContactValue({value,review}: {value:string;review?:boolean}) {
  return <span className="flex min-w-0 items-center gap-1.5 tabular-nums">
    <span className="truncate" title={value || undefined}>{value||"—"}</span>
    {review&&value&&!/[0-9]/.test(value)&&<Badge variant="warning-light" title="El valor guardado no contiene dígitos">Revisar</Badge>}
  </span>
}

type ToolbarProps={
  container:HTMLElement; search:string; searchInput:RefObject<HTMLInputElement|null>; category:string; categories:string[];
  onFilter:(category:string,search:string)=>void; query:FilterQuery; onQuery:(query:FilterQuery)=>void;
  columns:CascaderNode[]; visible:string[]; onColumns:(visible:string[])=>void; pinned:number; onUnpin:()=>void;
}
export function AgendaToolbar({container,search,searchInput,category,categories,onFilter,query,onQuery,columns,visible,onColumns,pinned,onUnpin}:ToolbarProps) {
  const [expandSearch,setExpandSearch]=useState(false)
  const toolbar=useRef<HTMLDivElement>(null)
  const count=countFilterRules(query)
  const focusSearch=()=>{
    setExpandSearch(true)
    requestAnimationFrame(()=>searchInput.current?.focus())
  }
  useEffect(()=>{
    const keyboard=(event:KeyboardEvent)=>{
      const target=event.composedPath()[0]
      if(event.key!=="/"||event.metaKey||event.ctrlKey||event.altKey||event.defaultPrevented||
        target instanceof HTMLElement&&target.closest("input,textarea,select,[contenteditable], [role='dialog'], [role='menu']")||
        document.querySelector("#overlay.open")||!toolbar.current?.isConnected)return
      event.preventDefault()
      setExpandSearch(true)
      requestAnimationFrame(()=>searchInput.current?.focus())
    }
    document.addEventListener("keydown",keyboard)
    return ()=>document.removeEventListener("keydown",keyboard)
  },[searchInput])
  return <div className={TOOLBAR} data-agenda-toolbar ref={toolbar}>
    {!(expandSearch||search)&&<Button type="button" variant="outline" size="icon" className="sm:hidden" aria-label="Buscar contactos" onClick={focusSearch}><SearchIcon aria-hidden="true" /></Button>}
    <InputGroup className={cn("w-full sm:w-64",!expandSearch&&!search&&"max-sm:hidden")}>
      <InputGroupAddon align="inline-start"><SearchIcon aria-hidden="true" /></InputGroupAddon>
      <InputGroupInput ref={searchInput} type="search" aria-label="Buscar contactos" aria-keyshortcuts="/" autoComplete="off" spellCheck={false}
        placeholder="Nombre, ID o email" value={search} onChange={event=>onFilter(category,event.currentTarget.value)} />
      <InputGroupAddon align="inline-end">
        {search?<InputGroupButton aria-label="Borrar búsqueda" size="icon-xs" onClick={()=>{onFilter(category,"");searchInput.current?.focus()}}><XIcon aria-hidden="true" /></InputGroupButton>
          :<Kbd aria-hidden="true" className="max-sm:hidden">/</Kbd>}
      </InputGroupAddon>
    </InputGroup>
    <Filters variant="advanced" advancedMode="popover" advancedAlign="start" size="sm" fields={filterFields} labels={filterLabels}
      operatorLabels={operators} className="w-lg max-w-[calc(100vw-1.5rem)] [--filter-field-width:7.5rem] [--filter-operator-width:6.5rem] [--filter-value-width:8rem]"
      query={query} onQueryChange={onQuery}
      trigger={<Button type="button" variant="outline" className={TOOL_BUTTON} aria-label="Filtros avanzados">
        <ListFilterIcon aria-hidden="true" /><span className="max-sm:sr-only">Filtros</span>
        {count>0&&<Badge variant="outline" radius="full" className="tabular-nums max-sm:hidden">{count}</Badge>}
      </Button>} />
    <Select value={category} items={categories.map(value=>({value,label:spanishType(value)}))}
      onValueChange={value=>{if(value)onFilter(String(value),search)}}>
      <SelectTrigger aria-label="Tipo de contacto"><SelectValue /></SelectTrigger>
      <SelectContent container={container} alignItemWithTrigger={false} align="start">
        {categories.map(value=><SelectItem key={value} value={value}>{spanishType(value)}</SelectItem>)}
      </SelectContent>
    </Select>
    <div className="ms-auto flex items-center gap-2 max-sm:gap-1.5">
      {!!pinned&&<Button type="button" variant="outline" className={TOOL_BUTTON} aria-label="Desfijar todos los contactos" onClick={onUnpin}>
        <PinOffIcon aria-hidden="true" /><span className="max-sm:sr-only">Desfijar ({pinned})</span>
      </Button>}
      <Cascader multiple items={columns} value={visible} searchScope="deep" revealSelected={false} onValueChange={onColumns}
        labels={{back:"Volver",empty:"Sin resultados",selectedCount:total=>total+" visibles",panelLabel:"Columnas visibles"}}>
        <CascaderTrigger aria-label="Columnas visibles" showIcon={false}
          render={<Button type="button" variant="outline" className={TOOL_BUTTON} />}>
          <Columns3Icon aria-hidden="true" /><span className="max-sm:sr-only">Columnas</span>
        </CascaderTrigger>
        <CascaderContent container={container} align="end" className="w-64">
          <CascaderPanel>
            <CascaderNav><CascaderInput placeholder="Buscar columnas…" /></CascaderNav>
            <CascaderBreadcrumb /><CascaderEmpty /><CascaderList><CascaderItems /></CascaderList><CascaderStatus />
          </CascaderPanel>
        </CascaderContent>
      </Cascader>
    </div>
  </div>
}

export function AgendaSelectionBar({count,onExport,onClear}: {count:number;onExport:()=>void;onClear:()=>void}) {
  return <div role="region" aria-label="Contactos seleccionados" className={cn(TOOLBAR,"bg-muted/40 justify-between")}>
    <p className="flex h-5 min-w-0 items-center gap-2 text-sm font-medium tabular-nums" aria-live="polite">
      {count} {count===1?"contacto seleccionado":"contactos seleccionados"}
    </p>
    <div className="flex items-center gap-2 max-sm:gap-1.5">
      <Button type="button" variant="outline" onClick={onClear}>Limpiar selección</Button>
      <Button type="button" variant="outline" aria-label="Exportar selección en CSV" className={TOOL_BUTTON} onClick={onExport}>
        <DownloadIcon aria-hidden="true" /><span className="max-sm:sr-only">Exportar CSV</span>
      </Button>
    </div>
  </div>
}
