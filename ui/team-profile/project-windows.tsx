import {Button} from './vendor/reui/button';
import {Separator} from './vendor/reui/separator';
import {createPortal} from 'react-dom';
import {Tabs,TabsList,TabsTrigger} from './vendor/reui/tabs';
import {Tooltip,TooltipContent,TooltipProvider,TooltipTrigger} from './vendor/reui/tooltip';
import {PlusIcon,XIcon} from 'lucide-react';
import {useLayoutEffect,useRef,type CSSProperties} from 'react';

const homeIcon = '/brand/project-window-icons/house.svg';

type ProjectTab = {id:string;title:string;selected:boolean;color:string|null;icon:string};
type ProjectWindowsProps = {
 tabs:ProjectTab[];
 homeSelected:boolean;
 onHome:()=>boolean;
 onCreate:()=>void;
 onOpen:(id:string)=>boolean;
 onClose:(id:string)=>boolean;
 container:HTMLElement;
 separatorTarget?:HTMLElement|null;
};

function OpenProjectTabs({tabs,homeSelected,onHome,onOpen,onClose}:Pick<ProjectWindowsProps,'tabs'|'homeSelected'|'onHome'|'onOpen'|'onClose'>){
 const viewport=useRef<HTMLDivElement>(null);
 const activeIndex=tabs.findIndex(tab=>tab.selected);
 const selected=homeSelected?'home':tabs[activeIndex]?.id;
 useLayoutEffect(()=>{
  const scrollport=viewport.current;
  const track=scrollport?.firstElementChild;
  if(!scrollport||!track)return;
  const reveal=()=>{
   if(!selected||!scrollport.clientWidth)return;
   if(selected==='home'){scrollport.scrollLeft=0;return;}
   const active=scrollport.querySelector('#'+CSS.escape('project-window-'+selected));
   if(!active)return;
   const bounds=scrollport.getBoundingClientRect();
   const tab=active.getBoundingClientRect();
   if(tab.right>bounds.right)scrollport.scrollLeft+=tab.right-bounds.right;
   else if(tab.left<bounds.left)scrollport.scrollLeft+=tab.left-bounds.left;
  };
  reveal();
  const frame=requestAnimationFrame(reveal);
  const observer=new ResizeObserver(reveal);
  observer.observe(track);
  observer.observe(scrollport);
  return ()=>{cancelAnimationFrame(frame);observer.disconnect();};
 },[activeIndex,selected,tabs.length]);
 if(!tabs.length)return null;
 return <Tabs value={selected??null} onValueChange={(value,event)=>{if(typeof value==='string'&&!(value==='home'?onHome():onOpen(value)))event.cancel();}}
  className="min-w-0">
  <TabsList aria-label="Proyectos abiertos" className="h-auto! w-full min-w-0 justify-start gap-1 bg-transparent p-0">
   <TabsTrigger value="home" id="project-window-home" data-home="" aria-controls="view"
    aria-label="Inicio" title="Inicio" className="h-8 w-8 flex-none bg-muted data-active:border-border dark:data-active:border-input">
    <span className="pw-home-icon" aria-hidden="true" style={{'--pw-home-icon': `url("${homeIcon}")`} as CSSProperties}>
     <img src={homeIcon} width={16} height={16} alt="" draggable={false}/>
    </span>
   </TabsTrigger>
   <div ref={viewport} className="pw-tabs">
    <div className="flex items-center gap-1 py-1">
     {tabs.map(tab=><div key={tab.id} role="presentation" className="pw-tab relative flex w-36 max-w-full flex-none items-center sm:w-48">
      <TabsTrigger value={tab.id} id={'project-window-'+tab.id} data-project={tab.id} aria-controls="view"
       title={tab.title} aria-label={tab.title}
       className="h-8 w-full min-w-0 justify-start bg-muted ps-3 pe-8 data-active:border-border dark:data-active:border-input"
       onClick={()=>{if(tab.selected)onOpen(tab.id);}}>
       {(tab.color||tab.icon)&&<span className="size-3 shrink-0 rounded-sm text-[10px] leading-3" style={{backgroundColor:tab.color||undefined}} aria-hidden="true">{tab.icon}</span>}
       <span className="truncate">{tab.title}</span>
      </TabsTrigger>
      <Button type="button" variant="ghost" size="icon-xs" className="pw-close"
       data-project={tab.id} aria-label={'Cerrar pestaña de '+tab.title} title={'Cerrar pestaña de '+tab.title}
       onClick={()=>onClose(tab.id)}>
       <XIcon aria-hidden="true"/>
      </Button>
     </div>)}
    </div>
   </div>
  </TabsList>
 </Tabs>;
}

export function ProjectWindows({tabs,homeSelected,onHome,onCreate,onOpen,onClose,container,separatorTarget}:ProjectWindowsProps){
 return <TooltipProvider>
  <div className="pw-window-controls flex items-center gap-1">
   <OpenProjectTabs {...{tabs,homeSelected,onHome,onOpen,onClose}}/>
   {separatorTarget&&createPortal(
    <Separator className="pw-bar-separator" data-orientation="horizontal" aria-hidden="true"/>,
    separatorTarget
   )}
   <Tooltip>
    <TooltipTrigger render={<Button type="button" variant="ghost" size="icon" className="pw-add"
     aria-label="Nuevo proyecto" onClick={onCreate}/>}>
     <PlusIcon aria-hidden="true"/>
    </TooltipTrigger>
    <TooltipContent container={container}>Nuevo proyecto</TooltipContent>
   </Tooltip>
  </div>
 </TooltipProvider>;
}
