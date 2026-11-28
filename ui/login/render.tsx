// Render the licensed block at build time. Its source stays in ignored vendor/.
import { renderToStaticMarkup } from 'react-dom/server';
import { Page } from './vendor/components/blocks/auth-1/page';
import { Button } from './vendor/components/ui/button';
import { Field, FieldLabel } from './vendor/components/ui/field';
import { Input } from './vendor/components/ui/input';
import { EyeOffIcon } from 'lucide-react';

console.log(JSON.stringify({
  page: renderToStaticMarkup(<Page />),
  eyeOff: renderToStaticMarkup(<EyeOffIcon aria-hidden="true" className="size-4" />),
  link: renderToStaticMarkup(<Button type="button" variant="link">Ya tengo cuenta</Button>),
  registerLink: renderToStaticMarkup(<Button type="button" variant="link" className="h-auto p-0" id="register-open">Regístrate Gratis</Button>),
  loginLink: renderToStaticMarkup(<Button type="button" variant="link" className="h-auto p-0" id="register-back">Iniciar sesión</Button>),
  nameField: renderToStaticMarkup(<Field className="gap-2"><FieldLabel htmlFor="register-name">Nombre</FieldLabel><Input id="register-name" name="name" type="text" className="bg-background" autoComplete="name" required maxLength={120} placeholder="Tu nombre" /></Field>),
  status: renderToStaticMarkup(<span id="login-feedback" role="status" aria-live="polite" className="sr-only" />),
}));
