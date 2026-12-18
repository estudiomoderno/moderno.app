import { createRoot } from 'react-dom/client';
import { DocumentLibrary } from './library';
import type { Context } from './types';

export function mount(host: HTMLElement, props: Context, onError: () => void) {
  const shadow = host.attachShadow({ mode: 'open' });
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = '/brand/office-documents/style.css?v=2114';
  const frame = document.createElement('div');
  frame.className = 'style-nova';
  const content = document.createElement('div');
  const portals = document.createElement('div');
  portals.className = 'reui-portals';
  frame.append(content, portals);
  shadow.append(sheet, frame);
  sheet.addEventListener('error', onError, { once: true });
  const root = createRoot(content, { onUncaughtError: onError });
  const theme = () => {
    const dark = document.body.classList.contains('dark');
    host.classList.toggle('dark', dark);
    frame.classList.toggle('dark', dark);
  };
  const observer = new MutationObserver(theme);
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  theme();
  const update = (context: Context) => root.render(<DocumentLibrary key={context.owner} context={context} container={portals} />);
  update(props);
  return {
    update,
    unmount() { observer.disconnect(); root.unmount(); },
  };
}
