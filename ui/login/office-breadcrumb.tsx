import { Fragment } from 'react';
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator,
} from './vendor/components/ui/breadcrumb';

export type OfficeCrumb = { label: string; href?: string; view?: string };

// ReUI Base Nova c-breadcrumb-1: https://reui.io/r/base-nova/c-breadcrumb-1.json
// Registry source SHA-256: 296f9fec89acc9427a09f45b871ae9df896d13b8ed6916f69b17bf3c1b4dadd3
export function OfficeBreadcrumb({ trail, onNavigate }: { trail: OfficeCrumb[]; onNavigate: (view: string) => void }) {
  return (
    <Breadcrumb aria-label="Ruta de Oficina">
      <BreadcrumbList>
        {trail.map(({ label, href, view }, index) => (
          <Fragment key={label}>
            {index > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem>
              {index === trail.length - 1 ? <BreadcrumbPage>{label}</BreadcrumbPage> : view && href ?
                <BreadcrumbLink href={href} onClick={event => {
                  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  onNavigate(view);
                }}>{label}</BreadcrumbLink> : <span>{label}</span>}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
