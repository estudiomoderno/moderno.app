import type { JSONContent } from '@tiptap/core';

export type Layout = {
  orientation: 'portrait' | 'landscape';
  margins: [number, number, number, number];
  header: string;
  footer: string;
  pageNumbers: boolean;
};

export type DocumentContent = {
  name: string;
  content: JSONContent;
  layout: Layout;
  projectId: string;
  sourceTemplateId?: string;
  folderId: string;
  archived: boolean;
  template: boolean;
  legal: boolean;
};

export type OfficeDocument = DocumentContent & {
  id: string;
  revision: number;
  updated: number;
  checkpoint: number;
  original?: { name: string; file: Blob; warnings: string[] };
};

export type Folder = { id: string; name: string };
export type Version = { revision: number; saved: number; snapshot: DocumentContent };
export type Project = { id: string; name: string; address: string; reference: string; client: string; title: string };
export type Contact = { id: string; name: string; address: string; email: string; taxId: string };
export type Legacy = {
  id: string; name: string; template: boolean; projectId: string;
  kind: string; client: string; status: string; date: string; sections: [string, string][];
  open: () => void;
};

export type Context = {
  owner: string;
  author: string;
  valid: () => boolean;
  canAutosave: () => boolean;
  projects: Project[];
  activeProjects: Project[];
  contacts: Contact[];
  study: { name: string; taxId: string; address: string; email: string };
  loadLogo: () => Promise<string | null>;
  documents: Legacy[];
  register: (guard: { dirty: () => boolean; leave: (next: () => void) => boolean } | null) => void;
  confirm: (actions: { valid: () => boolean; save: () => Promise<boolean>; leave: () => void }) => boolean;
  preview: (spec: { source: object; title: string; valid: () => boolean; generate: () => Promise<Blob>; action?: 'print' | 'share' | 'download' }) => boolean;
  projectId?: string;
  selectProject: (id: string) => void;
  closeProject: () => void;
};

export const blankContent: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };
export const defaultLayout: Layout = { orientation: 'portrait', margins: [20, 20, 20, 20], header: '', footer: '', pageNumbers: true };

export function snapshot(record: OfficeDocument): DocumentContent {
  const { name, content, layout, projectId, folderId, archived, template, legal, sourceTemplateId } = record;
  return { name, content, layout, projectId, folderId, archived, template, legal, ...(sourceTemplateId !== undefined ? { sourceTemplateId } : {}) };
}

export function createDocument(values: Partial<OfficeDocument> = {}): OfficeDocument {
  return {
    id: crypto.randomUUID(), revision: 0, updated: Date.now(), checkpoint: 0,
    name: 'Documento sin título', content: blankContent, layout: defaultLayout,
    projectId: '', folderId: '', archived: false, template: false, legal: false, ...values,
  };
}
