import {functionalUpdate,type RowSelectionState,type Updater} from "@tanstack/react-table"

type CatalogItem={id:string|number;name:string;cat?:string;code?:string;chapterCode?:string;chapterOrder?:number}
export type SharedChapters=Record<string,string[]>
export type CatalogNode<T extends CatalogItem>={
  id:string;name:string;code:string;order?:number;item?:T;children?:CatalogNode<T>[];
}

const originChapter=(item:CatalogItem)=>item.cat||"Sin capítulo"
export const catalogItemId=(item:CatalogItem)=>"item:"+item.id

export function itemChapters(item:CatalogItem,shared?:SharedChapters){
  return [...new Set([originChapter(item),...(shared?.[String(item.id)]||[])])]
}

export function catalogChapterCounts(chapter:CatalogNode<CatalogItem>){
  const children=chapter.children||[]
  const shared=children.filter(({item})=>item&&originChapter(item)!==chapter.name).length
  const own=children.length-shared
  return {own,shared,label:shared?own+" + "+shared+(shared===1?" compartida":" compartidas"):String(own)}
}

export function catalogGroups<T extends CatalogItem>(rows:T[],shared:SharedChapters|undefined,matches:(item:T,chapter:string)=>boolean,oneRowPerItem:boolean){
  const grouped=new Map<string,CatalogNode<T>>()
  const matchingRows:T[]=[]
  function group(chapter:string,source?:T){
    let node=grouped.get(chapter)
    if(!node){
      node={id:"chapter:"+chapter,name:chapter,code:source?.chapterCode||"",order:source?.chapterOrder,children:[]}
      grouped.set(chapter,node)
    }
    return node
  }
  // Keep the chapter heading and order from its own records, even when only a reference matches.
  for(const item of rows)group(originChapter(item),item)
  for(const item of rows){
    const origin=originChapter(item)
    const chapters=itemChapters(item,shared).filter(chapter=>matches(item,chapter))
    if(!chapters.length)continue
    matchingRows.push(item)
    for(const chapter of oneRowPerItem?chapters.slice(0,1):chapters){
      const id=chapter===origin?catalogItemId(item):"reference:"+encodeURIComponent(String(item.id))+":"+encodeURIComponent(chapter)
      group(chapter).children!.push({id,name:item.name,code:item.code||"",item})
    }
  }
  return {groups:[...grouped.values()].filter(node=>node.children?.length),matchingRows}
}

export function catalogRowSelection(rows:CatalogNode<CatalogItem>[],selection:RowSelectionState){
  const visible:RowSelectionState={}
  for(const {id,item} of rows)if(item&&selection[catalogItemId(item)])visible[id]=true
  return visible
}

export function updateCatalogSelection(rows:CatalogNode<CatalogItem>[],selection:RowSelectionState,updater:Updater<RowSelectionState>){
  const before=catalogRowSelection(rows,selection)
  const after=functionalUpdate(updater,before)
  const next={...selection}
  for(const {id,item} of rows){
    if(!item||!!before[id]===!!after[id])continue
    if(after[id])next[catalogItemId(item)]=true
    else delete next[catalogItemId(item)]
  }
  return next
}
