import { createRoot, type Root } from 'react-dom/client';
import { AuthGridBackground } from './vendor/components/blocks/auth-1/components/auth-grid-background';

const host = document.getElementById('login-grid')!;
const staticGrid = host.firstElementChild!;
let root: Root | undefined;

export function setGridActive(active: boolean) {
  if (active && !root) {
    root = createRoot(host);
    root.render(<AuthGridBackground cellSize={40} />);
  } else if (!active && root) {
    root.unmount();
    root = undefined;
    host.append(staticGrid);
  }
}
