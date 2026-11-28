import { useEffect, useRef, useState, type FormEvent } from 'react';
import { RefreshCwIcon } from 'lucide-react';
import { Button } from './vendor/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './vendor/components/ui/card';
import { Field, FieldLabel } from './vendor/components/ui/field';
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from './vendor/components/ui/input-otp';

export type VerificationProps = {
  email: string;
  resendAfter: number;
  verify: (token: string) => Promise<string | void>;
  resend: () => Promise<string | void>;
  goBack: () => void;
};

export function VerifyCode({ email, resendAfter, verify, resend, goBack }: VerificationProps) {
  const [code, setCode] = useState('');
  const [pending, setPending] = useState<'verify' | 'resend' | null>(null);
  const [message, setMessage] = useState('');
  const [valid, setValid] = useState(true);
  const [deadline, setDeadline] = useState(resendAfter);
  const [now, setNow] = useState(Date.now);
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));

  useEffect(() => {
    if (!seconds) return;
    const tick = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(tick);
  }, [seconds, now]);

  useEffect(() => {
    if (!valid && !pending) input.current?.focus();
  }, [valid, pending]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !/^[0-9]{6}$/.test(code)) return;
    busy.current = true;
    setPending('verify');
    setMessage('');
    try {
      const error = await verify(code);
      if (error) {
        setCode('');
        setValid(false);
        setMessage(error);
      }
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  async function sendAgain() {
    if (busy.current || seconds) return;
    busy.current = true;
    setPending('resend');
    setMessage('');
    try {
      const error = await resend();
      const sentAt = Date.now();
      setNow(sentAt);
      setDeadline(sentAt + 60_000);
      if (!error) {
        setCode('');
        setValid(true);
      }
      setMessage(error || 'Hemos solicitado un nuevo código. Revisa tu correo.');
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return (
    <div className="flex items-center justify-center">
      <Card className="mx-auto w-full max-w-md">
        <CardHeader>
          <CardTitle role="heading" aria-level={1}>Verifica tu correo</CardTitle>
          <CardDescription>
            Abre el correo enviado a{' '}
            <span className="text-foreground font-medium break-all">{email}</span>. Introduce el código de seis dígitos o sigue el enlace de confirmación si el mensaje lo incluye.
          </CardDescription>
        </CardHeader>
        <CardContent className="max-[359px]:px-1">
          <form id="register-verify-form" onSubmit={submit} aria-busy={pending === 'verify'}>
            <Field>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="otp-verification">Código</FieldLabel>
                <Button type="button" variant="outline" size="xs" onClick={sendAgain} disabled={Boolean(pending) || seconds > 0}>
                  <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
                  {pending === 'resend' ? 'Enviando…' : 'Reenviar código'}
                </Button>
              </div>
              <InputOTP ref={input} maxLength={6} id="otp-verification" required pattern="^[0-9]*$" value={code}
                autoFocus autoComplete="one-time-code" aria-invalid={!valid} disabled={Boolean(pending)}
                onChange={value => { setCode(value); setValid(true); }}>
                <InputOTPGroup className="*:data-[slot=input-otp-slot]:h-9 *:data-[slot=input-otp-slot]:w-11 *:data-[slot=input-otp-slot]:text-xl">
                  <InputOTPSlot index={0} />
                  <InputOTPSlot index={1} />
                  <InputOTPSlot index={2} />
                </InputOTPGroup>
                <InputOTPSeparator />
                <InputOTPGroup className="*:data-[slot=input-otp-slot]:h-9 *:data-[slot=input-otp-slot]:w-11 *:data-[slot=input-otp-slot]:text-xl">
                  <InputOTPSlot index={3} />
                  <InputOTPSlot index={4} />
                  <InputOTPSlot index={5} />
                </InputOTPGroup>
              </InputOTP>
              {seconds > 0 && <p className="text-muted-foreground text-xs">Podrás reenviar el código en {seconds} s.</p>}
              <p className="text-muted-foreground" role="status" hidden={!message}>{message}</p>
            </Field>
          </form>
        </CardContent>
        <CardFooter className="flex-col gap-2">
          <Button type="submit" form="register-verify-form" className="w-full" disabled={Boolean(pending) || code.length !== 6}>
            {pending === 'verify' ? 'Verificando…' : 'Verificar'}
          </Button>
          <Button type="button" variant="link" className="h-auto p-0" onClick={goBack} disabled={Boolean(pending)}>
            Volver a iniciar sesión
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
