import { useLayoutEffect, useRef } from 'react';
import {
  ArrowLeftIcon, Building2Icon, BellIcon, GlobeIcon, ReceiptIcon, UsersRoundIcon, UserRoundIcon,
  BookOpenIcon, CalendarDaysIcon, ChartNoAxesCombinedIcon, CircleHelpIcon, ClipboardListIcon, HouseIcon,
  ContactRoundIcon, FileTextIcon, FolderIcon, FolderOpenIcon, MailIcon, PackageIcon,
  PaintRollerIcon, PlayCircleIcon, WorkflowIcon, PlugIcon, BlocksIcon,
} from 'lucide-react';
import { SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem } from './vendor/components/ui/sidebar';

const icons = {
  home: HouseIcon,
  informes: ChartNoAxesCombinedIcon,
  agenda: ContactRoundIcon,
  mail: MailIcon,
  calendario: CalendarDaysIcon,
  workspace: ClipboardListIcon,
  biblioteca: PackageIcon,
  catalogo: PaintRollerIcon,
  proyectos: FolderOpenIcon,
  plantillas: FileTextIcon,
  tutoriales: PlayCircleIcon,
  documentacion: BookOpenIcon,
  soporte: CircleHelpIcon,
  automatizaciones: WorkflowIcon,
  plugins: BlocksIcon,
  integraciones: PlugIcon,
  'settings:back': ArrowLeftIcon,
  'settings:cuenta': UserRoundIcon,
  'settings:estudio': Building2Icon,
  'settings:equipo': UsersRoundIcon,
  'settings:facturacion': ReceiptIcon,
  'settings:ordenes': ClipboardListIcon,
  'settings:impuestos': ReceiptIcon,
  'settings:idioma': GlobeIcon,
  'settings:notificaciones': BellIcon,
};

export type Route = {
  view: string;
  label: string;
  current: boolean;
  count?: number;
};

export type Project = {
  id: string;
  title: string;
  updatedLabel: string;
  search: string;
  pinned: boolean;
};

export type Workspace = {
  title: string;
  home: Route;
  settings: Route[] | null;
  workspaceRoutes: Route[];
  officeRoutes: Route[];
  resources: Route[];
  projects: Project[];
  recent: Project[];
  projectId: string;
  account: { name: string; initials: string; avatar: string; study: string; email: string };
  commands: { label: string; run: () => void }[];
  canListProjects: boolean;
  unread: number;
  navigate: (view: string) => void;
  openProject: (id: string) => void;
  openNotifications: () => void;
  mountContent: (container: HTMLDivElement) => () => void;
};

export function WorkspaceContent({ mount }: { mount: Workspace['mountContent'] }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => mount(host.current!), [mount]);
  return <div ref={host} data-reui-workspace className="flex min-h-0 flex-1 flex-col" />;
}

export function WorkspaceRoutes({
  routes, navigate,
}: { routes: Route[]; navigate: Workspace['navigate'] }) {
  return routes.map(({ view, label, current, count }) => {
    const Icon = icons[view as keyof typeof icons] ?? FolderIcon;
    return (
      <SidebarMenuItem key={view}>
        <SidebarMenuButton
          data-desktop-view={view}
          aria-current={current ? 'page' : undefined}
          aria-label={label}
          isActive={current}
          onClick={() => navigate(view)}
        >
          <Icon aria-hidden="true" />
          <span>{label}</span>
        </SidebarMenuButton>
        {!!count && <SidebarMenuBadge>{count > 99 ? '99+' : count}</SidebarMenuBadge>}
      </SidebarMenuItem>
    );
  });
}
