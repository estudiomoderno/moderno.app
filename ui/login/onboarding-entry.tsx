import { createRoot } from 'react-dom/client';
import { Page } from '@/onboarding/page';
import type { OnboardingProps } from '@/onboarding/components/onboarding';

export async function mountOnboarding(host: HTMLElement, props: OnboardingProps) {
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = '/brand/reui-onboarding.css?v=2014';
  const outlet = document.createElement('div');
  outlet.id = 'moderno-onboarding-popups';
  try {
    await new Promise<void>((resolve, reject) => {
      style.onload = () => resolve();
      style.onerror = () => reject(new Error('No se cargó el estilo de registro.'));
      shadow.replaceChildren(style, outlet);
    });
  } catch (error) {
    shadow.replaceChildren();
    throw error;
  }

  const root = createRoot(outlet);
  root.render(<Page {...props} />);
  return () => {
    root.unmount();
    shadow.replaceChildren();
  };
}
