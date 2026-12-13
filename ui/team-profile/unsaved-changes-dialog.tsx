import { useRef } from 'react';
import { CardSimIcon } from 'lucide-react';
import { Frame, FramePanel } from './vendor/reui/frame';
import { SaveFailureAlert } from './save-failure-alert';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogTitle,
} from './vendor/reui/alert-dialog';

type Props = {
  container: HTMLElement;
  primaryLabel: string | null;
  discardLabel: string;
  busy: boolean;
  error: string;
  saveFailed: boolean;
  onSave: () => void;
  onContinue: () => void;
  onDiscard: () => void;
};

export function UnsavedChangesDialog({ container, primaryLabel, discardLabel, busy, error, saveFailed, onSave, onContinue, onDiscard }: Props) {
  const stay = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog open onOpenChange={(open, details) => {
      if (open) return;
      details.cancel();
      if (!busy) onContinue();
    }}>
      <AlertDialogContent container={container} initialFocus={stay} finalFocus={false}
        className="w-[calc(100%-2rem)] max-w-lg overflow-hidden p-0! ring-0">
        <Frame className="p-px">
          <FramePanel>
            <div className="flex items-start gap-3">
              <div data-slot="alert-dialog-media" className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-full border" aria-hidden="true">
                <CardSimIcon className="size-5" />
              </div>
              <div className="flex flex-col justify-center gap-1">
                <AlertDialogTitle className="text-sm font-semibold">{primaryLabel ? '¿Quieres guardar los cambios?' : '¿Descartar cambios?'}</AlertDialogTitle>
                <AlertDialogDescription className="text-muted-foreground text-sm">
                  {!primaryLabel ? 'Tienes cambios sin guardar. Puedes seguir editando o descartarlos.' : primaryLabel === 'Guardar como borrador'
                    ? 'Tienes cambios sin guardar. Puedes continuar editando, guardarlos como borrador o descartarlos.'
                    : 'Tienes cambios sin guardar. Puedes continuar editando, guardarlos o descartarlos.'}
                </AlertDialogDescription>
              </div>
            </div>
            {error && saveFailed && <div className="mt-3"><SaveFailureAlert detail={error} retry={onSave} retrying={busy}/></div>}
            {error && !saveFailed && <p className="text-destructive mt-3 text-sm" role="alert">{error}</p>}
            <AlertDialogFooter className="mt-6 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:justify-end">
              {primaryLabel&&<AlertDialogAction type="button" className="w-full sm:order-last sm:w-auto" disabled={busy} onClick={onSave}>
                {primaryLabel}
              </AlertDialogAction>}
              <AlertDialogCancel ref={stay} type="button" className="w-full sm:w-auto" disabled={busy}>
                Seguir editando
              </AlertDialogCancel>
              <AlertDialogAction type="button" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive w-full sm:order-first sm:w-auto" disabled={busy} onClick={onDiscard}>
                {discardLabel}
              </AlertDialogAction>
            </AlertDialogFooter>
          </FramePanel>
        </Frame>
      </AlertDialogContent>
    </AlertDialog>
  );
}
