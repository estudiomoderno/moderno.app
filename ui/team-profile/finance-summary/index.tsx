import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { FinanceCharts, type ChartProps } from './charts';
import { FinanceDashboard, type DashboardProps } from '../licensed/finance-dashboard/dashboard';
import { CashflowForecast, type ForecastProps } from '../licensed/finance-forecast/cashflow-forecast';

function surface(host: HTMLElement, onError: () => void, onReady?: (frame: HTMLDivElement) => void) {
  const shadow = host.attachShadow({ mode: 'open' });
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = '/brand/finance-summary/style.css?v=2111';
  const frame = document.createElement('div');
  frame.className = 'style-nova';
  const content = document.createElement('div');
  frame.append(content);
  sheet.addEventListener('error', onError, { once: true });
  if (onReady) sheet.addEventListener('load', () => onReady(frame), { once: true });
  shadow.append(sheet, frame);
  const root = createRoot(content, { onUncaughtError: onError });
  const theme = () => {
    const dark = document.body.classList.contains('dark');
    host.classList.toggle('dark', dark);
    frame.classList.toggle('dark', dark);
  };
  const observer = new MutationObserver(theme);
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  theme();
  return { root, frame, unmount() { observer.disconnect(); root.unmount(); } };
}

export function mountDashboard(host: HTMLElement, props: DashboardProps, onError: () => void, refocus: boolean) {
  const { root, frame, unmount } = surface(host, onError, refocus ? frame => {
    requestAnimationFrame(() => frame.querySelector<HTMLElement>('[data-finance-period-trigger]')?.focus({ preventScroll: true }));
  } : undefined);
  const portal = document.createElement('div');
  frame.append(portal);
  flushSync(() => root.render(<FinanceDashboard {...props} container={portal} />));
  return { unmount };
}

export function mount(host: HTMLElement, props: Omit<ChartProps, 'animate'>, onError: () => void) {
  const { root, unmount } = surface(host, onError);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const paint = () => root.render(<FinanceCharts {...props} animate={!motion.matches} />);
  motion.addEventListener('change', paint);
  paint();
  return { unmount() { motion.removeEventListener('change', paint); unmount(); } };
}

export function mountForecast(host: HTMLElement, props: ForecastProps, onError: () => void, refocus: "" | "period" | "month") {
  const { root, frame, unmount } = surface(host, onError, refocus ? frame => {
    requestAnimationFrame(() => frame.querySelector<HTMLElement>(`[data-finance-forecast-${refocus}]`)?.focus({ preventScroll: true }));
  } : undefined);
  const portal = document.createElement('div');
  frame.append(portal);
  flushSync(() => root.render(<CashflowForecast {...props} container={portal} />));
  return { unmount };
}
