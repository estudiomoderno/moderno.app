import {Button} from './vendor/reui/button';
import {Autocomplete,AutocompleteContent,AutocompleteEmpty,AutocompleteInput,AutocompleteItem,AutocompleteList} from './vendor/reui/autocomplete';
import {Tabs,TabsList,TabsTrigger} from './vendor/reui/tabs';
import {HouseIcon,PlusIcon,XIcon} from 'lucide-react';
import {useEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {folderTrack,folderTabStyles,SHELL_TOKENS} from './licensed/project-folder-track';

type ProjectTab = {id:string;title:string;selected:boolean};
type ProjectOption = {id:string;value:string;search:string};
type ProjectWindowsProps = {
 tabs:ProjectTab[];
 projects:ProjectOption[];
 searchOpen:boolean;
 onSearchToggle:()=>void;
 onSearchClose:(focus?:boolean)=>void;
 onList:()=>void;
 onOpen:(id:string)=>boolean;
 onClose:(id:string)=>boolean;
 container:HTMLElement;
};

function FolderTabs({tabs,onOpen,onClose}:Pick<ProjectWindowsProps,'tabs'|'onOpen'|'onClose'>){
 const viewport=useRef<HTMLDivElement>(null);
 const selected=tabs.find(tab=>tab.selected)?.id;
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
 },[selected,tabs.length]);
 if(!tabs.length)return null;
 const activeIndex=tabs.findIndex(tab=>tab.selected);
 const track=folderTrack(tabs.length,activeIndex);
 const trackStyle={
  '--folder-track-width':track.width+'px',
  '--folder-track-compact':(track.width*37/45)+'px',
 } as CSSProperties;
 const viewBox='0 0 '+track.width+' 45';
 return <Tabs ref={viewport} value={selected??null} onValueChange={(value,event)=>{if(typeof value==='string'&&!onOpen(value))event.cancel();}}
  className={SHELL_TOKENS+' pw-tabs'} style={trackStyle}>
  <div className="pw-folder-track relative">
   <svg viewBox={viewBox} fill="none" aria-hidden="true" preserveAspectRatio="none" className={folderTabStyles.stacked}>
    {track.stacked.map(tab=><path key={tab.index} d={tab.path} className={tab.tint}/>)}
   </svg>
   {track.raised&&<div aria-hidden="true" className={folderTabStyles.shadow}>
    <svg viewBox={viewBox} fill="none" preserveAspectRatio="none" className={folderTabStyles.raised}>
     <path data-folder-raised d={track.raised} fill="currentColor"/>
    </svg>
   </div>}
   <TabsList aria-label="Proyectos abiertos" className={folderTabStyles.list}>
    {tabs.map((tab,index)=><div key={tab.id} role="presentation" className="pw-tab relative h-full flex-none"
     style={{width:100*track.widths[index]/track.width+'%'}}>
     <TabsTrigger value={tab.id} id={'project-window-'+tab.id} data-project={tab.id} aria-controls="view"
      title={tab.title} aria-label={tab.title} className={folderTabStyles.tab+' pw-tab-select'}
      onClick={()=>{if(tab.selected)onOpen(tab.id);}}>
      <span className={folderTabStyles.label+' pw-tab-title'}>{tab.title}</span>
     </TabsTrigger>
     <Button type="button" variant="ghost" size="icon-xs" className="pw-close"
      data-project={tab.id} aria-label={'Cerrar pestaña de '+tab.title} title={'Cerrar pestaña de '+tab.title}
      onClick={()=>onClose(tab.id)}>
      <XIcon aria-hidden="true"/>
     </Button>
    </div>)}
   </TabsList>
  </div>
 </Tabs>;
}

export function ProjectWindows({tabs,projects,searchOpen,onSearchToggle,onSearchClose,onList,onOpen,onClose,container}:ProjectWindowsProps){
 const [query,setQuery]=useState(''),input=useRef<HTMLInputElement>(null);
 const norm=(value:string)=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const matches=useMemo(()=>projects.filter(item=>norm(item.search).includes(norm(query))).slice(0,50),[projects,query]);
 useEffect(()=>{setQuery('');if(searchOpen)input.current?.focus();},[searchOpen]);
 function choose(id:string){if(onOpen(id))onSearchClose();}
 return <div className="pw-window-controls flex items-center gap-1" data-search-open={searchOpen}>
  <Button size="icon" variant="outline" className="relative pw-all" aria-label="Ver todos los proyectos" title="Ver todos los proyectos" onClick={onList}>
   <HouseIcon aria-hidden="true"/>
  </Button>
  <FolderTabs tabs={tabs} onOpen={onOpen} onClose={onClose}/>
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
        {(item:ProjectOption)=><AutocompleteItem key={item.id} value={item} className="pw-project-choice" onClick={()=>choose(item.id)}>{item.value}</AutocompleteItem>}
       </AutocompleteList>
      </AutocompleteContent>}
     </Autocomplete>
    </div>
   </div>
  </div>
 </div>;
}
