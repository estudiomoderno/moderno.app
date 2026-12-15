import type { ReactNode } from 'react';
import { CircleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from './vendor/reui/alert';
import { Button } from './vendor/reui/button';

// ReUI Base Nova, Alert 4.
export function SaveFailureAlert({ detail, retry, retrying = false, children }: {
  detail: string;
  retry: () => void;
  retrying?: boolean;
  children?: ReactNode;
}) {
  return <Alert variant="destructive" data-save-failure>
    <CircleAlertIcon aria-hidden="true"/>
    <AlertTitle>No se han podido guardar los cambios</AlertTitle>
    <AlertDescription>
      {detail && <p>{detail}</p>}
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" disabled={retrying} onClick={retry}>Reintentar</Button>
        {children}
      </div>
    </AlertDescription>
  </Alert>;
}

export function VersionUpdateFailure({ detail, download, retry, downloading = false, retrying = false }: {
  detail: string;
  download: () => void;
  retry: () => void;
  downloading?: boolean;
  retrying?: boolean;
}) {
  return <div className="mx-auto w-full max-w-3xl rounded-lg bg-background">
    <Alert variant="destructive">
      <CircleAlertIcon aria-hidden="true"/>
      <AlertTitle>Actualización en pausa</AlertTitle>
      <AlertDescription>
        <p>{detail}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" disabled={downloading} onClick={download}>Descargar cambios actuales</Button>
          <Button type="button" size="sm" variant="outline" disabled={retrying} onClick={retry}>Reintentar guardado</Button>
        </div>
      </AlertDescription>
    </Alert>
  </div>;
}
