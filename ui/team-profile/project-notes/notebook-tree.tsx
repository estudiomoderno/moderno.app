import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {FileTextIcon,PenToolIcon,NotebookIcon} from 'lucide-react';
import {useTree} from '@headless-tree/react';
import {hotkeysCoreFeature,syncDataLoaderFeature} from '@headless-tree/core';
import {Tree,TreeItem,TreeItemLabel} from '../vendor/reui/tree';
import {Sidebar,SidebarContent,SidebarHeader,SidebarInput,SidebarInset,SidebarProvider} from '../licensed/project-notes/sidebar/sidebar';
import type {Notebook,NotePage} from './types';

const ROOT='moderno-note-tree';
const normalize=(value:string)=>value.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
type NoteNode={id:string;name:string;book:boolean;record?:Notebook|NotePage;children:string[]};

export function NotebookTree({books,children,header,legacy,open,onSelect,selection,bookActions,pageActions}:{
 books:Notebook[];children:ReactNode;header:ReactNode;legacy:ReactNode;open:boolean;onSelect:(id:string)=>void;selection:string;
 bookActions:(id:string)=>ReactNode;pageActions:(id:string)=>ReactNode;
}){
 const [query,search]=useState('');
 const needle=normalize(query.trim());
 const nodes=useMemo(()=>{
  const root:NoteNode={id:ROOT,name:'Cuadernos',book:true,children:[]};
  const entries=new Map([[ROOT,root]]);
  for(const book of books){
   const pages=normalize(book.label).includes(needle)?book.pages:book.pages.filter(page=>normalize(page.label).includes(needle));
   if(needle&&!normalize(book.label).includes(needle)&&!pages.length)continue;
   const id='book:'+book.id;
   root.children.push(id);
   entries.set(id,{id,name:book.label,book:true,record:book,children:pages.map(page=>page.id)});
   for(const page of pages)entries.set(page.id,{id:page.id,name:page.label,book:false,record:page,children:[]});
  }
  return entries;
 },[books,needle]);
 const tree=useTree<NoteNode>({
  rootItemId:ROOT,
  getItemName:item=>item.getItemData()?.name||'',isItemFolder:item=>Boolean(item.getItemData()?.book),
  dataLoader:{getItem:id=>nodes.get(id)!,getChildren:id=>nodes.get(id)?.children||[]},
  onPrimaryAction:item=>{if(item.isFolder())return;onSelect(item.getId());},
  features:[syncDataLoaderFeature,hotkeysCoreFeature],
 });
 useEffect(()=>{
  tree.rebuildTree();
  for(const node of nodes.values())if(node.id!==ROOT&&node.book&&(needle||node.children.includes(selection)))tree.getItemInstance(node.id).expand();
 },[nodes,needle,selection,tree]);
 return <SidebarProvider className="h-full min-h-0 w-full overflow-hidden">
  <Sidebar data-project-notes-rail collapsible="none" className={open?'flex w-full shrink-0 md:w-(--sidebar-width) md:border-e md:border-sidebar-border':'hidden'}>
   <SidebarHeader>{header}
    <SidebarInput type="search" value={query} onChange={event=>search(event.target.value)} aria-label="Buscar cuadernos o páginas" placeholder="Buscar cuadernos o páginas"/>
   </SidebarHeader>
   <SidebarContent data-project-notes-folders role="navigation" aria-label="Cuadernos y páginas">
    {legacy}
    <Tree tree={tree} toggleIconType="chevron" indent={12} className="px-2" aria-label="Árbol de cuadernos">
     {tree.getItems().map(item=>{
      const node=nodes.get(item.getId());if(!node?.record)return null;
      const record=node.record,page='type' in record?record:null;
      return <div key={node.id} className="flex min-w-0 items-center gap-1" role="presentation">
       <TreeItem item={item} className="min-w-0 flex-1 text-start" aria-current={node.id===selection?'page':undefined}>
        <TreeItemLabel className="min-w-0 gap-2 not-in-data-[folder=true]:ps-2 in-aria-[current=page]:bg-accent">
         {page?.type==='canvas'&&page.preview?<img alt="" decoding="async" loading="lazy" src={page.preview} className="h-9 w-7 rounded-sm border object-contain"/>:
          page?.type==='document'?<FileTextIcon className="size-4" aria-hidden="true"/>:page?<PenToolIcon className="size-4" aria-hidden="true"/>:
           <NotebookIcon style={{color:'color' in record?record.color:undefined}} className="size-4" aria-hidden="true"/>}
         <span className="min-w-0 truncate" title={node.name}>{node.name}</span>
        </TreeItemLabel>
       </TreeItem>
       {page?pageActions(page.id):bookActions(record.id)}
      </div>;
     })}
    </Tree>
    {!nodes.get(ROOT)?.children.length&&<p className="text-muted-foreground px-3 py-5 text-sm">{needle?'No se encontraron cuadernos ni páginas.':'Crea un cuaderno para empezar.'}</p>}
   </SidebarContent>
  </Sidebar>
  <SidebarInset data-project-notes-editor className={open?'hidden min-h-0 min-w-0 overflow-hidden md:flex':'min-h-0 min-w-0 overflow-hidden'}>{children}</SidebarInset>
 </SidebarProvider>;
}
