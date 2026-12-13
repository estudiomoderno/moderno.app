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
