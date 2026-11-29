import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Pattern } from '@/app-shell-source/c-sidebar-1';
import { type Workspace } from './app-shell-workspace';

Object.assign(window, {
  ModernoReuiShell: {
    mount(host: HTMLElement, initial: Workspace, recover: (error: unknown) => void) {
      const root = createRoot(host, { onUncaughtError: error => queueMicrotask(() => recover(error)) });
      flushSync(() => root.render(<Pattern workspace={initial} />));
      return {
        update: (workspace: Workspace) => root.render(<Pattern workspace={workspace} />),
        unmount: () => root.unmount(),
      };
    },
  },
});
