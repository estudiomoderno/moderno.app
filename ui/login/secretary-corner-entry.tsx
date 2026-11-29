import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import { AiChat } from '@/secretary-corner-source/ai-chat';
import type { ThreadRecord } from '@/secretary-corner-source/data';

export type SecretaryCornerSession = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => {
    activeId: string;
    threads: ThreadRecord[];
    draft: string;
    pending: { id: string; threadId: string; label: string } | null;
    carryFromHome: boolean;
    navigation: number;
  };
  setDraft: (value: string) => void;
  setThreads: (update: (threads: ThreadRecord[]) => ThreadRecord[]) => void;
  setActiveId: (id: string) => void;
  newChat: () => void;
  send: (value: string, sources?: string[]) => Promise<boolean>;
  stop: () => void;
};

export async function mountSecretaryCorner(
  host: HTMLElement, session: SecretaryCornerSession, recover: (error: unknown) => void,
) {
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = '/brand/reui-secretario-corner.css?v=2016';
  const outlet = document.createElement('div');
  outlet.id = 'secretario-corner-portals';
  await new Promise<void>((resolve,reject) => {
    style.onload = () => resolve();
    style.onerror = () => reject(Error('No se pudo cargar el estilo del Secretario.'));
    shadow.append(style,outlet);
  });

  const root = createRoot(outlet, {onUncaughtError: error => queueMicrotask(() => recover(error))});
  root.render(<><AiChat session={session}/><Toaster theme="system"/></>);
  return {unmount:() => root.unmount()};
}
