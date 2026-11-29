import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { AppShell } from '@/app-shell-source/app-shell';
import { type Workspace } from './app-shell-workspace';

Object.assign(window, {
  ModernoReuiShell: {
    mount(host: HTMLElement, initial: Workspace, recover: (error: unknown) => void) {
      const root = createRoot(host, { onUncaughtError: error => queueMicrotask(() => recover(error)) });
      flushSync(() => root.render(<AppShell workspace={initial} />));
      return {
        update: (workspace: Workspace) => root.render(<AppShell workspace={workspace} />),
        unmount: () => root.unmount(),
      };
    },
  },
});
