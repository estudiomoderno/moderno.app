import * as React from 'react';
import {
 Breadcrumb,
 BreadcrumbItem,
 BreadcrumbList,
 BreadcrumbPage,
} from './vendor/reui/breadcrumb';
import {Button} from './vendor/reui/button';
import {InputGroup,InputGroupAddon,InputGroupButton,InputGroupInput} from './vendor/reui/input-group';
import {Tabs,TabsList,TabsTrigger} from './vendor/reui/tabs';
import {
 CalculatorIcon,
 CalendarDaysIcon,
 ChartNoAxesCombinedIcon,
 CirclePlayIcon,
 ContactRoundIcon,
 FileTextIcon,
 FolderKanbanIcon,
 LandmarkIcon,
 LayoutTemplateIcon,
 LayoutDashboardIcon,
 LayoutGridIcon,
 LifeBuoyIcon,
 ListTodoIcon,
 MailIcon,
 MessageSquareIcon,
 PackageIcon,
 PlugIcon,
 PlusIcon,
 PuzzleIcon,
 ReceiptTextIcon,
 SearchIcon,
 SettingsIcon,
 Share2Icon,
 ShieldCheckIcon,
 WrenchIcon,
 ZapIcon,
} from 'lucide-react';

type Crumb={label:string;view?:string};
type PageBreadcrumbProps={
 items:Crumb[];
 onNavigate:(view:string)=>boolean|void;
 /* Compatibility with the previous loader while open tabs renew their cache. */
 finance?:Crumb[];
 current?:string;
 search?:string;
 onSearch?:(value:string)=>void;
 onNewQuote?:()=>boolean|void;
 onShare?:()=>void;
};

export function PageBreadcrumbs({items,onNavigate,finance,current,search,onSearch,onNewQuote,onShare}:PageBreadcrumbProps){
 if(finance?.length)return <FinanceToolbar finance={finance} current={current} search={search} onNavigate={onNavigate} onSearch={onSearch} onCreate={onNewQuote} onShare={onShare} />;
 const item=items.at(-1)??{label:'Moderno.app'};
 const Icon=routeIcons[item.view as keyof typeof routeIcons]??LayoutGridIcon;
 return <Breadcrumb>
  <BreadcrumbList>
   <BreadcrumbItem>
    <BreadcrumbPage className="flex min-w-0 items-center gap-2 text-[13px] font-medium">
     <Icon className="size-4 shrink-0" aria-hidden="true" />
     <span className="truncate">{item.label}</span>
    </BreadcrumbPage>
   </BreadcrumbItem>
  </BreadcrumbList>
 </Breadcrumb>;
}

type FinanceToolbarProps={
 finance:Crumb[];
 current?:string;
 search?:string;
 onNavigate:(view:string)=>boolean|void;
 onSearch?:(value:string)=>void;
 onCreate?:()=>boolean|void;
 actionLabel?:string;
 onShare?:()=>void;
 budgetMode?:string|null;
 onBudgetMode?:(value:string)=>void;
};

const financeIcons={informes:LayoutDashboardIcon,facturas:ReceiptTextIcon,contabilidad:LandmarkIcon,presupuestos:FileTextIcon,prevision:ChartNoAxesCombinedIcon,vistaproyecto:FolderKanbanIcon};
const routeIcons={
 home:LayoutDashboardIcon,proyectos:FolderKanbanIcon,proyecto:FolderKanbanIcon,estancia:FolderKanbanIcon,
 informes:LayoutDashboardIcon,facturas:ReceiptTextIcon,presupuestos:FileTextIcon,contabilidad:LandmarkIcon,prevision:ChartNoAxesCombinedIcon,vistaproyecto:FolderKanbanIcon,
 workspace:ListTodoIcon,agenda:ContactRoundIcon,mail:MailIcon,calendario:CalendarDaysIcon,conversaciones:MessageSquareIcon,
 biblioteca:PackageIcon,catalogo:WrenchIcon,automatizaciones:ZapIcon,utilidades:CalculatorIcon,integraciones:PlugIcon,plugins:PuzzleIcon,
 plantillas:LayoutTemplateIcon,tutoriales:CirclePlayIcon,soporte:LifeBuoyIcon,ajustes:SettingsIcon,admin:ShieldCheckIcon,
};

export function FinanceToolbar({finance,current,search='',actionLabel='',onNavigate,onSearch,onCreate,onShare,budgetMode,onBudgetMode}:FinanceToolbarProps){
 const sectionsRef=React.useRef<HTMLDivElement>(null);
 const searchRef=React.useRef<HTMLInputElement>(null);
 // Keep keyboard focus and the selected label visible in the horizontal scroller.
 function revealTab(tab:HTMLElement){
  const sections=sectionsRef.current;
  if(!sections)return;
  const bounds=sections.getBoundingClientRect();
  const target=tab.getBoundingClientRect();
  if(target.left<bounds.left+3)sections.scrollTo({left:sections.scrollLeft+target.left-bounds.left-3,behavior:'instant'});
  else if(target.right>bounds.right-3)sections.scrollTo({left:sections.scrollLeft+target.right-bounds.right+3,behavior:'instant'});
 }
 React.useLayoutEffect(()=>{
  const sections=sectionsRef.current;
  const list=sections?.querySelector('[role="tablist"]');
  if(!sections||!list)return;
  const reveal=()=>{
   const tab=list.querySelector<HTMLElement>('[aria-current="page"]');
   if(tab)revealTab(tab);
  };
  reveal();
  // The host is reattached during route rendering. Recheck after the browser restores its scroll position.
  const frame=requestAnimationFrame(reveal);
  const observer=new ResizeObserver(reveal);
  observer.observe(sections);
  observer.observe(list);
  return ()=>{cancelAnimationFrame(frame);observer.disconnect();};
 },[current]);
 return <div className="flex w-full min-w-0 flex-col gap-2 font-sans">
  {/* ReUI navbar-1 header with its line Tabs and the Finance action group. */}
  <header className="finance-navbar border-border bg-background flex w-full shrink-0 flex-col gap-3 border-b">
   <div className="finance-navbar-row flex min-h-9 min-w-0 items-center justify-between">
    <Tabs value={current??null} data-horizontal="" className="min-w-0 max-w-full" onValueChange={(value,details)=>{
     if(typeof value==='string'&&onNavigate(value)===false)details.cancel();
    }}>
     <div ref={sectionsRef} className="finance-sections">
      <TabsList variant="line" aria-label="Secciones de Finanzas">
       {finance.map(item=>{
        const Icon=financeIcons[item.view as keyof typeof financeIcons]??LayoutGridIcon;
        return <TabsTrigger key={item.view} value={item.view} data-finance-view={item.view}
         aria-current={current===item.view?'page':undefined} className="gap-2 px-2.5 motion-reduce:transition-none motion-reduce:after:transition-none"
         onFocus={event=>revealTab(event.currentTarget)}>
         <Icon className="size-4" aria-hidden="true" />{item.label}
        </TabsTrigger>;
       })}
      </TabsList>
     </div>
    </Tabs>
    {current!=='vistaproyecto'&&<div className="finance-navbar-controls flex min-w-0 items-center justify-end gap-2">
     <InputGroup className="finance-navbar-search" role="search" aria-label="Buscar en Finanzas">
      <InputGroupAddon>
       <InputGroupButton onClick={()=>searchRef.current?.focus()}><SearchIcon aria-hidden="true" />Buscar</InputGroupButton>
      </InputGroupAddon>
      <InputGroupInput ref={searchRef} id="finance-search" type="search" autoComplete="off" value={search}
       onChange={event=>onSearch?.(event.currentTarget.value)} placeholder="Factura, presupuesto, cliente o proyecto" aria-label="Buscar en Finanzas" />
     </InputGroup>
     <div className="finance-navbar-actions ml-auto flex max-w-full shrink-0 items-center gap-2">
      {actionLabel&&<Button type="button" className="min-w-0 shrink whitespace-normal" onClick={onCreate}><PlusIcon aria-hidden="true" /><span>{actionLabel}</span></Button>}
      <Button type="button" variant="outline" size="icon" aria-label="Compartir Finanzas" title="Compartir" onClick={onShare}><Share2Icon aria-hidden="true" /></Button>
     </div>
    </div>}
   </div>
  </header>
  {budgetMode && <Tabs value={budgetMode} data-horizontal="" onValueChange={value=>onBudgetMode?.(String(value))}>
   <TabsList variant="line" aria-label="Vistas de presupuestos" className="finance-subsections max-w-full">
    <TabsTrigger value="quotes" className="px-2.5 text-xs motion-reduce:transition-none motion-reduce:after:transition-none">Documentos</TabsTrigger>
    <TabsTrigger value="projects" className="px-2.5 text-xs motion-reduce:transition-none motion-reduce:after:transition-none">Seguimiento por proyecto</TabsTrigger>
   </TabsList>
  </Tabs>}
 </div>;
}
