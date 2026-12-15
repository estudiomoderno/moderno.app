import { useRef, type FormEvent } from 'react';
import { CircleHelpIcon, ClapperboardIcon, MessagesSquareIcon, Trash2Icon } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle } from './vendor/reui/alert-dialog';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './vendor/reui/empty-nova';
import { Field, FieldLabel } from './vendor/reui/field';
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from './vendor/reui/frame';
import { Input } from './vendor/reui/input';

type ConfirmationProps = {
  kind: 'confirm'; message: string; label: string; extraLabel?: string;
  onCancel: () => void; onConfirm: () => void; onExtra: () => void;
  container?: HTMLElement;
};

function Confirmation({ message, label, extraLabel, onCancel, onConfirm, onExtra, container }: ConfirmationProps) {
  const cancel = useRef<HTMLButtonElement>(null);
  const handled = useRef(false);
  function finish(action: () => void) {
    if (handled.current) return;
    handled.current = true;
    queueMicrotask(action);
  }
  return (
    <AlertDialog open onOpenChange={(_, details) => details.cancel()}>
      <AlertDialogContent size={extraLabel ? 'default' : 'sm'} container={container} initialFocus={cancel} finalFocus={false}>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive"><Trash2Icon aria-hidden="true" /></AlertDialogMedia>
          <AlertDialogTitle>Confirmar</AlertDialogTitle>
          <AlertDialogDescription className="whitespace-pre-line">{message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancel} variant="ghost" onClick={() => finish(onCancel)}>Cancelar</AlertDialogCancel>
          {extraLabel && <AlertDialogAction variant="outline" onClick={() => finish(onExtra)}>{extraLabel}</AlertDialogAction>}
          <AlertDialogAction variant="destructive" onClick={() => finish(onConfirm)}>{label}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const calculators = [
  { title: 'Papel pintado', description: 'Rollos necesarios', result: 'wpRes', fields: [
    ['wpAn', 'Ancho a empapelar (m)', '', 0.01], ['wpAl', 'Altura de pared (m)', '', 0.01],
    ['wpRw', 'Ancho del rollo (m)', '0.53', 0.01], ['wpRl', 'Largo del rollo (m)', '10.05', 0.01],
    ['wpRp', 'Rapport del dibujo (cm, 0 si es liso)', '0', 1],
  ] },
  { title: 'Pintura', description: 'Litros necesarios', result: 'ptRes', fields: [
    ['ptM2', 'Superficie a pintar (m²)', '', 0.01], ['ptCap', 'Manos', '2', 1], ['ptRen', 'Rendimiento (m²/L)', '12', 1],
  ] },
  { title: 'Baldosas y pavimento', description: 'Cajas con merma', result: 'bdRes', fields: [
    ['bdM2', 'Superficie (m²)', '', 0.01], ['bdCaja', 'm² por caja', '1.44', 0.01], ['bdMer', 'Merma (%)', '10', 1],
  ] },
] as const;

type UtilitiesProps = { kind: 'utilities'; onCalculate: (root: ShadowRoot | Document) => void };

function Utilities({ onCalculate }: UtilitiesProps) {
  function calculate(event: FormEvent<HTMLInputElement>) {
    onCalculate(event.currentTarget.getRootNode() as ShadowRoot);
  }
  return (
    <section className="flex min-w-0 flex-col gap-5" data-reui-utilities>
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">Utilidades</h1>
        <p className="text-muted-foreground text-sm">Calculadoras rápidas de obra e interiorismo</p>
      </header>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,21rem),1fr))] gap-4">
        {calculators.map(({ title, description, result, fields }) => (
          <Frame key={result} className="self-start">
            <FrameHeader>
              <FrameTitle role="heading" aria-level={2}>{title}</FrameTitle>
              <FrameDescription>{description}</FrameDescription>
            </FrameHeader>
            <FramePanel className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {fields.map(([id, label, initial, step], i) => (
                  <Field key={id} className={fields.length % 2 !== 0 && (result === 'wpRes' ? i === fields.length - 1 : i === 0) ? 'col-span-2' : undefined}>
                    <FieldLabel htmlFor={id}>{label}</FieldLabel>
                    <Input id={id} inputMode="decimal" type="number" step={step} defaultValue={initial} onInput={calculate} />
                  </Field>
                ))}
              </div>
              <output id={result} className="bg-muted block rounded-md px-3 py-2 text-sm tabular-nums [&>b]:text-xl [&>small]:text-muted-foreground">—</output>
            </FramePanel>
          </Frame>
        ))}
      </div>
      <p className="text-muted-foreground text-xs">Resultados orientativos. Comprueba el lote y las medidas del fabricante.</p>
    </section>
  );
}

type UnavailableProps = { kind: 'unavailable'; title: string };

function Unavailable({ title }: UnavailableProps) {
  const Icon = title === 'Tutoriales' ? ClapperboardIcon : title === 'Conversaciones' ? MessagesSquareIcon : CircleHelpIcon;
  return (
    <section className="flex min-w-0 flex-col gap-5" data-reui-unavailable>
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <Empty className="min-h-48 border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon"><Icon aria-hidden="true" /></EmptyMedia>
          <EmptyTitle>Próximamente</EmptyTitle>
          <EmptyDescription>Esta sección todavía no está disponible.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </section>
  );
}

export function SharedSurfaces(props: ConfirmationProps | UtilitiesProps | UnavailableProps) {
  if (props.kind === 'confirm') return <Confirmation {...props} />;
  if (props.kind === 'utilities') return <Utilities {...props} />;
  return <Unavailable {...props} />;
}
