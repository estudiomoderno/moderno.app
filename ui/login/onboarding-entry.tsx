import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Page } from '@/onboarding/page';
import { RegistrationToolbar, type OnboardingProps } from '@/onboarding/components/onboarding';

async function mount(host: HTMLElement, content: ReactNode) {
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = '/brand/reui-onboarding.css?v=2021';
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
  root.render(content);
  return () => {
    root.unmount();
    shadow.replaceChildren();
  };
}

export function mountOnboarding(host: HTMLElement, props: OnboardingProps) {
  return mount(host, <Page {...props} />);
}

export function mountRegistrationProgress(host: HTMLElement, onBack: () => void) {
  return mount(host, <RegistrationToolbar currentStep={0} onBack={onBack} />);
}
