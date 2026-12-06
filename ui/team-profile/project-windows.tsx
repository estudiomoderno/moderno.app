import {Button} from './vendor/reui/button';
import {Separator} from './vendor/reui/separator';
import {createPortal} from 'react-dom';
import {Autocomplete,AutocompleteContent,AutocompleteEmpty,AutocompleteInput,AutocompleteItem,AutocompleteList} from './vendor/reui/autocomplete';
import {Tabs,TabsList,TabsTrigger} from './vendor/reui/tabs';
import {PlusIcon,XIcon} from 'lucide-react';
import {useEffect,useMemo,useRef,useState} from 'react';

type ProjectTab = {id:string;title:string;selected:boolean};
type ProjectOption = {id:string;value:string;search:string};
type ProjectWindowsProps = {
 tabs:ProjectTab[];
 projects:ProjectOption[];
 searchOpen:boolean;
 onSearchToggle:()=>void;
 onSearchClose:(focus?:boolean)=>void;
 onOpen:(id:string)=>boolean;
 onClose:(id:string)=>boolean;
 container:HTMLElement;
 separatorTarget?:HTMLElement|null;
};

function OpenProjectTabs({tabs,onOpen,onClose}:Pick<ProjectWindowsProps,'tabs'|'onOpen'|'onClose'>){
 const viewport=useRef<HTMLDivElement>(null);
 const activeIndex=tabs.findIndex(tab=>tab.selected);
 const selected=tabs[activeIndex]?.id;
 useEffect(()=>{
  const scrollport=viewport.current;
  const track=scrollport?.firstElementChild;
  if(!scrollport||!track)return;
  const reveal=()=>{
   const active=scrollport.querySelector('[aria-selected=true]');
   if(!active||!scrollport.clientWidth)return;
   const bounds=scrollport.getBoundingClientRect();
   const tab=active.getBoundingClientRect();
   if(tab.right>bounds.right)scrollport.scrollLeft+=tab.right-bounds.right;
   else if(tab.left<bounds.left)scrollport.scrollLeft+=tab.left-bounds.left;
  };
  const observer=new ResizeObserver(reveal);
  observer.observe(track);
  observer.observe(scrollport);
  return ()=>observer.disconnect();
 },[activeIndex,selected,tabs.length]);
 if(!tabs.length)return null;
 return <Tabs ref={viewport} value={selected??null} onValueChange={(value,event)=>{if(typeof value==='string'&&!onOpen(value))event.cancel();}}
  className="pw-tabs">
  <TabsList aria-label="Proyectos abiertos" className="h-auto! w-max justify-start gap-1 bg-transparent px-0 py-1">
   {tabs.map(tab=><div key={tab.id} role="presentation" className="pw-tab relative w-36 flex-none sm:w-48">
    <TabsTrigger value={tab.id} id={'project-window-'+tab.id} data-project={tab.id} aria-controls="view"
     title={tab.title} aria-label={tab.title}
     className="h-8 w-full justify-start bg-muted ps-3 pe-8 data-active:border-border dark:data-active:border-input"
     onClick={()=>{if(tab.selected)onOpen(tab.id);}}>
     <span className="truncate">{tab.title}</span>
    </TabsTrigger>
    <Button type="button" variant="ghost" size="icon-xs" className="pw-close"
     data-project={tab.id} aria-label={'Cerrar pestaña de '+tab.title} title={'Cerrar pestaña de '+tab.title}
     onClick={()=>onClose(tab.id)}>
     <XIcon aria-hidden="true"/>
    </Button>
   </div>)}
  </TabsList>
 </Tabs>;
}

export function ProjectWindows({tabs,projects,searchOpen,onSearchToggle,onSearchClose,onOpen,onClose,container,separatorTarget}:ProjectWindowsProps){
 const [query,setQuery]=useState(''),input=useRef<HTMLInputElement>(null);
 const norm=(value:string)=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const matches=useMemo(()=>projects.filter(item=>norm(item.search).includes(norm(query))).slice(0,50),[projects,query]);
 useEffect(()=>{setQuery('');if(searchOpen)input.current?.focus();},[searchOpen]);
 return <div className="pw-window-controls flex items-center gap-1" data-search-open={searchOpen}>
  <OpenProjectTabs tabs={tabs} onOpen={onOpen} onClose={onClose}/>
  {separatorTarget&&createPortal(
   <Separator className="pw-bar-separator" data-orientation="horizontal" aria-hidden="true"/>,
   separatorTarget
  )}
  <div className="pw-search-group">
   <Button variant="ghost" size="icon" className="pw-add" aria-label="Abrir otro proyecto" title="Abrir otro proyecto" aria-expanded={searchOpen} aria-controls="project-inline-search" onClick={onSearchToggle}>
    <PlusIcon aria-hidden="true"/>
   </Button>
   <div id="project-inline-search" className="pw-search-collapse" data-open={String(searchOpen)} inert={!searchOpen}>
    <div className="pw-search-inner w-full max-w-xs">
     <Autocomplete items={matches} filter={null} value={query} onValueChange={setQuery} itemToStringValue={(item:any)=>item.value} autoHighlight onOpenChange={(open,details)=>{if(!open&&details.reason==='escape-key')onSearchClose(true);}}>
      <AutocompleteInput ref={input} placeholder="Buscar proyecto" aria-label="Buscar proyecto para abrir" onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();onSearchClose(true);}}}/>
      {searchOpen&&<AutocompleteContent container={container}>
       <AutocompleteEmpty>No hay proyectos que coincidan.</AutocompleteEmpty>
       <AutocompleteList>
        {(item:ProjectOption)=><AutocompleteItem key={item.id} value={item} className="pw-project-choice" onClick={()=>onOpen(item.id)}>{item.value}</AutocompleteItem>}
       </AutocompleteList>
      </AutocompleteContent>}
     </Autocomplete>
    </div>
   </div>
  </div>
 </div>;
}
