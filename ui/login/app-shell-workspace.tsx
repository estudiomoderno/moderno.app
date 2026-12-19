import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import {
  ArrowLeftIcon, Building2Icon, BellIcon, ReceiptIcon, SettingsIcon, UsersRoundIcon, UserRoundIcon,
  BookOpenIcon, ChartNoAxesCombinedIcon, CircleHelpIcon,
  ContactRoundIcon, FileTextIcon, FolderIcon, PackageIcon,
  PaintRollerIcon, PlayCircleIcon, WorkflowIcon, PlugIcon, BlocksIcon,
} from 'lucide-react';
import type { ProjectTools } from '../team-profile/project-tool-icons';
import type { ProjectRow, ProjectSearchResultsProps } from '../team-profile/projects-overview';
import { Frame, FramePanel } from '../team-profile/vendor/reui/frame';
import type { OfficeCrumb } from './office-breadcrumb';
export { projectToolIcons } from '../team-profile/project-tool-icons';
export { OfficeBreadcrumb } from './office-breadcrumb';

const icons = {
  informes: ChartNoAxesCombinedIcon,
  agenda: ContactRoundIcon,
  biblioteca: PackageIcon,
  catalogo: PaintRollerIcon,
  plantillas: FileTextIcon,
  tutoriales: PlayCircleIcon,
  documentacion: BookOpenIcon,
  soporte: CircleHelpIcon,
  automatizaciones: WorkflowIcon,
  plugins: BlocksIcon,
  integraciones: PlugIcon,
  'settings:back': ArrowLeftIcon,
  'settings:preferencias': SettingsIcon,
  'settings:cuenta': UserRoundIcon,
  'settings:integraciones': PlugIcon,
  'settings:estudio': Building2Icon,
  'settings:equipo': UsersRoundIcon,
  'settings:facturacion': ReceiptIcon,
  'settings:impuestos': ReceiptIcon,
};

const mainMenuIcons = new Map([
  ['home', 'secretario'], ['proyectos', 'proyectos'], ['oficina', 'oficina'],
  ['mail', 'mail'], ['calendario', 'calendario'], ['workspace', 'tareas'],
]);

function navIcon(view: string, active: boolean) {
  const name = mainMenuIcons.get(view);
  if (name) {
    const source = `/brand/main-menu-icons/${name}-${active ? 'activo' : 'inactivo'}.svg`;
    return <span className="main-menu-icon" aria-hidden="true"
      style={{ '--main-menu-icon-source': `url("${source}")` } as CSSProperties}>
      <img src={source} width={16} height={16} alt="" draggable={false} />
    </span>;
  }
  const Icon = icons[view as keyof typeof icons] ?? FolderIcon;
  return <Icon aria-hidden="true" />;
}

export type Route = {
  view: string;
  label: string;
  current: boolean;
  count?: number;
};

export type Project = {
  id: string;
  title: string;
};

export type AccountCommand = {
  id: 'cuenta' | 'preferencias' | 'estudio' | 'impuestos' | 'facturacion' | 'equipo' | 'integraciones' | 'notifications' | 'logout';
  label: string;
  current?: boolean;
  run: () => void;
};

export type ProjectSearch = {
  scope: string;
  rows: (query: string) => ProjectRow[];
  open: (id: number) => void;
  mount: (host: HTMLElement, onError: () => void) => {
    update: (props: Omit<ProjectSearchResultsProps, 'container'|'resolveCover'>) => void;
    unmount: () => void;
  } | null;
};

export type Workspace = {
  title: string;
  home: Route;
  settings: Route[] | null;
  workspaceRoutes: Route[];
  officeRoutes: Route[];
  resources: Route[];
  recent: Project[];
  projectId: string;
  projectSearch: ProjectSearch | null;
  projectTools?: ProjectTools;
  officeTrail?: OfficeCrumb[];
  navigateCrumb: (view: string) => void;
  account: { name: string; initials: string; avatar: string; study: string; studyInitials: string; email: string };
  commands: AccountCommand[];
  listProjects: (Route & { href: string }) | null;
  navigate: (view: string) => void;
  openProject: (id: string) => void;
  mountContent: (container: HTMLDivElement) => () => void;
};

export function WorkspaceFrame({ mount, header }: { mount: Workspace['mountContent']; header: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => mount(host.current!), [mount]);
  // Basic Frame (@reui/c-frame-1) with the app header in its header slot.
  return <Frame dense className="w-full flex-1 min-h-0" data-reui-workspace-frame>
    {header}
    <FramePanel ref={host} data-reui-workspace className="flex min-h-0 min-w-0 flex-1 flex-col border-0 p-0 pl-2 shadow-none" />
  </Frame>;
}

export function Marks({ size }: { size: string }) {
  return <>
    <img className={size + " object-contain dark:hidden"} src="/brand/moderno_app_simbolo_negro.svg?v=36747" alt="" />
    <img className={size + " object-contain hidden dark:block"} src="/brand/moderno_app_simbolo_blanco.svg?v=36747" alt="" />
  </>;
}

export type RunAction = (action: () => void) => void;
export type NavChild = { id: string; label: string; isActive: boolean; activate: () => void };
export type NavItem = Omit<NavChild, 'activate'> & {
  icon: ReactNode;
  activate?: () => void;
  search?: () => void;
  badge?: number;
  children?: NavChild[];
};

export function navItems(workspace: Workspace, run: RunAction, requestSearch: () => void): { home?: NavItem; main: NavItem[]; secondary: NavItem[] } {
  const child = ({ view, label, current }: Route): NavChild => ({
    id: view, label, isActive: current, activate: () => run(() => workspace.navigate(view)),
  });
  const leaf = (route: Route): NavItem => ({
    ...child(route), icon: navIcon(route.view, route.current), badge: route.count || undefined,
  });
  const { officeRoutes, workspaceRoutes, resources, settings, listProjects } = workspace;
  const secondary = resources.map(leaf);
  if (settings) return { main: settings.map(leaf), secondary };

  const mail = officeRoutes.find(route => route.view === 'mail');
  const calendar = workspaceRoutes.find(route => route.view === 'calendario');
  const tasks = workspaceRoutes.find(route => route.view === 'workspace');
  const office = [...officeRoutes.filter(route => route !== mail), ...workspaceRoutes.filter(route => route !== tasks && route !== calendar)];
  const projects: NavChild[] = workspace.recent.map(project => ({
    id: 'proyecto:' + project.id, label: project.title, isActive: project.id === workspace.projectId,
    activate: () => run(() => workspace.openProject(project.id)),
  }));
  if (listProjects) projects.unshift(child(listProjects));
  const main: NavItem[] = [];
  if (projects.length) {
    const isActive = Boolean(workspace.projectId || listProjects?.current);
    main.push({
      id: 'proyectos', label: 'Proyectos', icon: navIcon('proyectos', isActive),
      isActive, children: projects, search: workspace.projectSearch ? requestSearch : undefined,
    });
  }
  if (office.length) {
    const isActive = office.some(route => route.current);
    main.push({ id: 'oficina', label: 'Oficina', icon: navIcon('oficina', isActive), isActive, children: office.map(child) });
  }
  if (mail) main.push(leaf(mail));
  if (calendar) main.push(leaf(calendar));
  if (tasks) main.push(leaf(tasks));
  return { home: leaf(workspace.home), main, secondary };
}
