import { useLayoutEffect, useRef } from 'react';
import {
  BookOpenIcon, CalendarDaysIcon, ChartNoAxesCombinedIcon, CircleHelpIcon, ClipboardListIcon,
  ContactRoundIcon, FileTextIcon, FolderIcon, FolderOpenIcon, MailIcon, PackageIcon,
  PaintRollerIcon, PlayCircleIcon, WorkflowIcon, PlugIcon, BlocksIcon,
} from 'lucide-react';
import { SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem } from './vendor/components/ui/sidebar';

const icons = {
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
};

export type Route = {
  view: keyof typeof icons;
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
  routes: Route[];
  resources: Route[];
  projects: Project[];
  recent: Project[];
  projectId: string;
  account: { name: string; initials: string; avatar: string; study: string; plan: string };
  commands: { label: string; run: () => void }[];
  canCreate: boolean;
  navigate: (view: string) => void;
  openProject: (id: string) => void;
  newProject: () => void;
  mountContent: (container: HTMLDivElement) => () => void;
};

export function WorkspaceContent({ mount }: { mount: Workspace['mountContent'] }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => mount(host.current!), [mount]);
  return <div ref={host} data-reui-workspace className="flex min-h-0 flex-1 flex-col" />;
}

export function WorkspaceRoutes({
  routes, collapsed, navigate, rowClass,
}: { routes: Route[]; collapsed: boolean; navigate: Workspace['navigate']; rowClass: string }) {
  return routes.map(({ view, label, current, count }) => {
    const Icon = icons[view] ?? FolderIcon;
    return (
      <SidebarMenuItem key={view}>
        <SidebarMenuButton
          data-desktop-view={view}
          aria-current={current ? 'page' : undefined}
          aria-label={label}
          isActive={current}
          tooltip={collapsed ? label : undefined}
          onClick={() => navigate(view)}
          className={rowClass}
        >
          <Icon aria-hidden="true" />
          <span>{label}</span>
        </SidebarMenuButton>
        {!collapsed && !!count && <SidebarMenuBadge>{count > 99 ? '99+' : count}</SidebarMenuBadge>}
      </SidebarMenuItem>
    );
  });
}
