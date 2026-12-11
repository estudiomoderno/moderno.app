import * as React from 'react';
import {Button} from './vendor/reui/button';
import {InputGroup,InputGroupAddon,InputGroupButton,InputGroupInput} from './vendor/reui/input-group';
import {Separator} from './vendor/reui/separator';
import {Tabs,TabsList,TabsTrigger} from './vendor/reui/tabs';
import {
 ChartNoAxesCombinedIcon,
 FileTextIcon,
 LandmarkIcon,
 LayoutDashboardIcon,
 LayoutGridIcon,
 PlusIcon,
 ReceiptTextIcon,
 SearchIcon,
 Share2Icon,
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

export function PageBreadcrumbs({onNavigate,finance,current,search,onSearch,onNewQuote,onShare}:PageBreadcrumbProps){
 return finance?.length?<FinanceToolbar finance={finance} current={current} search={search} onNavigate={onNavigate} onSearch={onSearch} onCreate={onNewQuote} onShare={onShare} />:null;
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

const financeIcons={informes:LayoutDashboardIcon,facturas:ReceiptTextIcon,contabilidad:LandmarkIcon,presupuestos:FileTextIcon,prevision:ChartNoAxesCombinedIcon};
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
  {/* ReUI Base Nova c-tabs-8 line variant, oriented horizontally for Finance. */}
  <header className="finance-navbar bg-background flex w-full shrink-0 flex-col gap-2">
   <div className="finance-navbar-row flex min-h-9 min-w-0 items-center justify-between">
    <Tabs value={current??null} data-horizontal="" className="min-w-0 max-w-full" onValueChange={(value,details)=>{
     if(typeof value==='string'&&onNavigate(value)===false)details.cancel();
    }}>
     <div ref={sectionsRef} className="finance-sections">
      <TabsList variant="line" aria-label="Secciones de Finanzas">
       {finance.map(item=>{
        const Icon=financeIcons[item.view as keyof typeof financeIcons]??LayoutGridIcon;
        return <TabsTrigger key={item.view} value={item.view} data-finance-view={item.view}
         onClick={() => { if (current === item.view && (item.view === 'facturas' || item.view === 'presupuestos')) onNavigate(item.view); }}
         aria-current={current===item.view?'page':undefined} className="shrink-0 gap-2 motion-reduce:transition-none motion-reduce:after:transition-none"
         onFocus={event=>revealTab(event.currentTarget)}>
         <Icon className="size-4" aria-hidden="true" />{item.label}
        </TabsTrigger>;
       })}
      </TabsList>
     </div>
    </Tabs>
    <div className="finance-navbar-controls flex min-w-0 items-center justify-end gap-2">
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
    </div>
   </div>
   <Separator data-horizontal="" data-finance-navbar-divider />
  </header>
  {budgetMode && <Tabs value={budgetMode} data-horizontal="" onValueChange={value=>onBudgetMode?.(String(value))}>
   <TabsList variant="line" aria-label="Vistas de presupuestos" className="finance-subsections max-w-full">
    <TabsTrigger value="quotes" className="px-2.5 text-xs motion-reduce:transition-none motion-reduce:after:transition-none">Documentos</TabsTrigger>
    <TabsTrigger value="projects" className="px-2.5 text-xs motion-reduce:transition-none motion-reduce:after:transition-none">Seguimiento por proyecto</TabsTrigger>
   </TabsList>
  </Tabs>}
 </div>;
}
