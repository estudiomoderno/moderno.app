// Render the licensed block at build time. Its source stays in ignored vendor/.
import { renderToStaticMarkup } from 'react-dom/server';
import { Page } from './vendor/components/blocks/auth-1/page';
import { Button } from './vendor/components/ui/button';
import { EyeOffIcon } from 'lucide-react';

console.log(JSON.stringify({
  page: renderToStaticMarkup(<Page />),
  eyeOff: renderToStaticMarkup(<EyeOffIcon aria-hidden="true" className="size-4" />),
  link: renderToStaticMarkup(<Button type="button" variant="link">Ya tengo cuenta</Button>),
  status: renderToStaticMarkup(<span id="login-feedback" role="status" aria-live="polite" className="sr-only" />),
}));
