import { useLayoutEffect, useRef, type ReactNode } from 'react';
import {
  ArrowLeftIcon, Building2Icon, BellIcon, GlobeIcon, ReceiptIcon, UsersRoundIcon, UserRoundIcon,
  BookOpenIcon, CalendarDaysIcon, ChartNoAxesCombinedIcon, CircleHelpIcon, ClipboardListIcon, HouseIcon,
  ContactRoundIcon, FileTextIcon, FolderIcon, FolderOpenIcon, MailIcon, PackageIcon,
  PaintRollerIcon, PlayCircleIcon, WorkflowIcon, PlugIcon, BlocksIcon,
} from 'lucide-react';
import type { ProjectTools } from '../team-profile/project-tool-icons';
import type { ProjectRow, ProjectSearchResultsProps } from '../team-profile/projects-overview';
import type { OfficeCrumb } from './office-breadcrumb';
export { projectToolIcons } from '../team-profile/project-tool-icons';
export { OfficeBreadcrumb } from './office-breadcrumb';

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
  commands: { label: string; run: () => void }[];
  listProjects: (Route & { href: string }) | null;
  navigate: (view: string) => void;
  openProject: (id: string) => void;
  mountContent: (container: HTMLDivElement) => () => void;
};

export function WorkspaceContent({ mount, className }: { mount: Workspace['mountContent']; className: string }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => mount(host.current!), [mount]);
  return <div ref={host} data-reui-workspace className={className} />;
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
  const leaf = (route: Route): NavItem => {
    const { view, count } = route;
    const Icon = icons[view as keyof typeof icons] ?? FolderIcon;
    return { ...child(route), icon: <Icon aria-hidden="true" />, badge: count || undefined };
  };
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
  if (projects.length) main.push({
    id: 'proyectos', label: 'Proyectos', icon: <FolderOpenIcon aria-hidden="true" />,
    isActive: Boolean(workspace.projectId || listProjects?.current), children: projects, search: workspace.projectSearch ? requestSearch : undefined,
  });
  if (office.length) main.push({
    id: 'oficina', label: 'Oficina', icon: <Building2Icon aria-hidden="true" />,
    isActive: office.some(route => route.current),
    children: office.map(child),
  });
  if (mail) main.push(leaf(mail));
  if (calendar) main.push(leaf(calendar));
  if (tasks) main.push(leaf(tasks));
  return { home: leaf(workspace.home), main, secondary };
}
