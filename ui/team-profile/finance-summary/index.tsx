import { createRoot } from 'react-dom/client';
import { FinanceCharts, type ChartProps } from './charts';

export function mount(host: HTMLElement, props: Omit<ChartProps, 'animate'>, onError: () => void) {
  const shadow = host.attachShadow({ mode: 'open' });
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = '/brand/finance-summary/style.css?v=1';
  const frame = document.createElement('div');
  frame.className = 'style-nova';
  shadow.append(sheet, frame);
  sheet.addEventListener('error', onError, { once: true });
  const root = createRoot(frame, { onUncaughtError: onError });
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const theme = () => {
    const dark = document.body.classList.contains('dark');
    host.classList.toggle('dark', dark);
    frame.classList.toggle('dark', dark);
  };
  const observer = new MutationObserver(theme);
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  theme();
  const paint = () => root.render(<FinanceCharts {...props} animate={!motion.matches} />);
  motion.addEventListener('change', paint);
  paint();
  return { unmount() { observer.disconnect(); motion.removeEventListener('change', paint); root.unmount(); } };
}
