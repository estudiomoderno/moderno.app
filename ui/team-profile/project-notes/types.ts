import type { JSONContent } from '@tiptap/react';
import type { WhiteboardInitialData } from '../licensed/project-notes/board/whiteboard';

export type DocumentPage={id:string;label:string;type:'document';content:JSONContent};
export type CanvasPage={id:string;label:string;type:'canvas';content:WhiteboardInitialData};
export type NotePage=DocumentPage|CanvasPage;
export type Notebook={id:string;label:string;color:string;pages:NotePage[]};
export type NotesValue={v:1;books:Notebook[];previous?:unknown};
export type LegacyNote={value:string;busy:boolean;dirty:boolean;readOnly:boolean;error?:string;status?:string};
export type Status={busy:boolean;dirty:boolean;error?:string;legacy:LegacyNote};
export type NotesConnection={
 value:NotesValue;selection:string;readOnly:boolean;legacy:LegacyNote;
 change:(value:NotesValue)=>void;select:(id:string)=>void;save:()=>Promise<boolean>;
 editLegacy:(value:string)=>void;saveLegacy:()=>Promise<boolean>;
 upload:(file:File)=>Promise<string>;load:(source:string)=>Promise<string>;valid:()=>boolean;
};
