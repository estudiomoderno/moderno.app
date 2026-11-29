// Compile the verified registry sources. Moderno supplies records and actions
// to ReUI's components, including the sidebar, the inset and the search dialog.
import { createHash } from 'node:crypto';

export const sourceHashes = {
  'c-sidebar-1': '32d8095081d9d1b8f21187b62f65aa0c8c5a9321f8bd6b5226730fc329a021a6',
  'chat-search-dialog': 'd9c5e5a91538b573bf8611716a87733ac4fb83c2b8caf4cfddf3e71612fd5793',
};

function between(source, from, to, replacement = '') {
  const start = source.indexOf(from);
  const end = source.indexOf(to, Math.max(start, 0) + from.length);
  if (start < 0 || end < 0) throw Error('Cambió la estructura de ReUI: ' + from);
  return source.slice(0,start) + replacement + source.slice(end);
}

export function adapt(name, source) {
  if (createHash('sha256').update(source).digest('hex') !== sourceHashes[name]) {
    throw Error('Revisar la actualización de ReUI: ' + name);
  }
  return transforms[name](source);
}

function adaptSidebar(source) {
  const imports = between(source.slice(0,source.indexOf('interface Workspace')), 'import {\n  Card,', 'import {\n  DropdownMenu,')
    .replace('useState, type ReactNode','useRef, useState, type RefObject')
    .replace('  DropdownMenuShortcut,\n','')
    .replace('  SidebarGroupAction,\n','').replace('  SidebarMenuAction,\n','').replace('  SidebarMenuBadge,\n','')
    .replace('  SidebarTrigger,','  SidebarTrigger,\n  useSidebar,');

  // Keep the registry's tile dimensions and supply the two official logo assets.
  const mark = between(source.slice(source.indexOf('function BrandMark('),source.indexOf('// Header switcher.')), '      <svg', '    </span>',
    `      <img className="size-3 object-contain dark:hidden" src="/brand/moderno_app_simbolo_negro.svg?v=36747" alt="" />
      <img className="size-3 object-contain hidden dark:block" src="/brand/moderno_app_simbolo_blanco.svg?v=36747" alt="" />
`).replace('bg-sidebar-primary text-sidebar-primary-foreground ','');

  const workspaceNav = between(source.slice(source.indexOf('function WorkspaceNav()'),source.indexOf('// Project rows,')),
    '          {NAV.map','        </SidebarMenu>', '          <WorkspaceRoutes routes={items} navigate={navigate} />\n')
    .replace('function WorkspaceNav()', 'function WorkspaceNav({ label, items, navigate }: { label?: string; items: Route[]; navigate: Workspace["navigate"] })')
    .replace('<SidebarGroupLabel>Workspace</SidebarGroupLabel>', '{label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}');

  let projectNav = source.slice(source.indexOf('function ProjectNav()'),source.indexOf('// Footer account menu.'));
  projectNav = between(projectNav, '      <SidebarGroupAction', '      <SidebarGroupContent>')
    .replace('function ProjectNav()', 'function ProjectNav({ workspace, search, select }: { workspace: Workspace; search: () => void; select: (id: string) => void })')
    .replace('>Projects</SidebarGroupLabel>', '>Proyectos</SidebarGroupLabel>');
  projectNav = between(projectNav, '          {PROJECTS.map', '    </SidebarGroup>', `          <SidebarMenuItem>
            <SidebarMenuButton aria-label="Buscar proyecto" onClick={search}>
              <SearchIcon aria-hidden="true" />
              <span>Buscar proyecto</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
      <SidebarGroupLabel>Recientes</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {workspace.recent.map(project => (
            <SidebarMenuItem key={project.id}>
              <SidebarMenuButton isActive={project.id === workspace.projectId} onClick={() => select(project.id)} aria-label={project.title}>
                <FolderIcon aria-hidden="true" />
                <span>{project.title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
`);

  const account = source.slice(source.indexOf('function AccountMenu()'),source.indexOf('// One run in the deployment list.'))
    .replace('function AccountMenu()', 'function AccountMenu({ workspace, run }: { workspace: Workspace; run: (action: () => void) => void })')
    .replace('size="lg"', 'size="lg" aria-label="Perfil"')
    .replace('<AvatarImage src="https://github.com/shadcn.png" alt="" />','<AvatarImage src={workspace.account.avatar || undefined} alt="" />')
    .replace('<AvatarFallback>NR</AvatarFallback>','<AvatarFallback>{workspace.account.initials}</AvatarFallback>')
    .replaceAll('Nadia Rahman','{workspace.account.name}')
    .replace('nadia@reui.io','{workspace.account.email}')
    .replace('side="right" align="end"','side="left" align="end"')
    .replace(/<DropdownMenuItem>([\s\S]*?)<\/DropdownMenuItem>/g, (item) => {
      const labels = { Profile:'Perfil', Billing:'Facturación', Notifications:'Notificaciones', 'Sign out':'Cerrar sesión' };
      const [original,label] = Object.entries(labels).find(([name]) => item.includes('\n                '+name+'\n')) ?? [];
      if (!original) throw Error('Cambió el menú de cuenta de ReUI');
      return item.replace('<DropdownMenuItem>', '<DropdownMenuItem onClick={() => { const action = workspace.commands.find(command => command.label === "'+label+'"); if (action) run(action.run) }}>')
        .replace('\n                '+original+'\n','\n                '+label+'\n')
        .replace(/                <DropdownMenuShortcut>.*<\/DropdownMenuShortcut>\n/,'');
    });

  let workbench = source.slice(source.indexOf('function Workbench('),source.indexOf('// The full anatomy'));
  workbench = workbench
    .replace('function Workbench({ workspaceName }: { workspaceName: string }) {', `function Workbench({ workspace, headerTrigger }: { workspace: Workspace; headerTrigger: RefObject<HTMLButtonElement | null> }) {
  const { isMobile, open, openMobile } = useSidebar()`)
    .replace('<SidebarInset className="min-w-0 overflow-hidden">','<SidebarInset role="presentation" className="min-w-0 overflow-hidden md:peer-data-[variant=inset]:ml-2 md:peer-data-[variant=inset]:mr-0 md:peer-data-[variant=inset]:peer-data-[state=collapsed]:mr-2">')
    .replace('<header className=', '<header id="desktop-header" className=')
    .replace('<SidebarTrigger className="-ml-1" />', `<SidebarTrigger ref={headerTrigger} className="-ml-1" aria-expanded={isMobile ? openMobile : open}
          aria-label={isMobile ? "Abrir menú" : open ? "Ocultar menú" : "Desplegar menú lateral"} />`)
    .replace('<Breadcrumb className="min-w-0">','<Breadcrumb className="min-w-0 flex-1">')
    .replace('<BreadcrumbLink href="#" className="truncate">',`<BreadcrumbLink href="/es/" className="truncate" onClick={event => {
                if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                event.preventDefault()
                workspace.navigate("home")
              }}>`)
    .replace('{workspaceName}','{workspace.account.study}')
    .replace('>Deployments</BreadcrumbPage>',' className="block truncate">{workspace.title}</BreadcrumbPage>')
    .replace('<BreadcrumbItem>\n              <BreadcrumbPage', '<BreadcrumbItem className="min-w-0">\n              <BreadcrumbPage');
  workbench = between(workbench,'        <Button variant="outline"', '      </header>',
    '        <div data-reui-project-actions />\n        <div className="desktop-actions" data-reui-app-actions />\n');
  workbench = between(workbench,'      <div className="flex-1 overflow-auto p-4">', '    </SidebarInset>',
    '      <WorkspaceContent mount={workspace.mountContent} />\n');

  // The inset follows the sidebar in the DOM for the registry's peer selectors.
  const pattern = source.slice(source.indexOf('export function Pattern()'))
    .replace('export function Pattern() {\n  const [workspace, setWorkspace] = useState<Workspace>(WORKSPACES[0])',
      'export function Pattern({ workspace }: { workspace: Workspace }) {')
    .replace('className="relative h-dvh min-h-0 w-full overflow-hidden"', 'className="relative h-dvh min-h-0 w-full overflow-hidden [&>[data-slot=sidebar]]:order-last"');
  let layout = between(pattern, '      <Sidebar variant=', '    </SidebarProvider>', '      <Layout workspace={workspace} />\n');
  if (!layout.includes('<Layout workspace={workspace} />')) throw Error('Cambió el proveedor de ReUI');

  const regionalSidebar = between(pattern.slice(pattern.indexOf('      <Sidebar variant='),pattern.indexOf('    </SidebarProvider>')),
    '          <WorkspaceSwitcher', '        </SidebarHeader>', `          <div className="flex items-center gap-2">
            <BrandMark className="size-8 rounded-lg [&>img]:size-4" />
            <span className="flex-1" aria-hidden="true" />
            <Notifications count={workspace.unread} onOpen={() => run(workspace.openNotifications)} />
            <SidebarTrigger aria-expanded={isMobile ? openMobile : open}
              aria-label={isMobile ? "Cerrar menú" : "Comprimir menú lateral"}
              onClick={() => { if (!isMobile) requestAnimationFrame(() => headerTrigger.current?.focus()) }} />
          </div>
`)
    .replace('<Sidebar variant="inset" className="absolute h-full">','<Sidebar variant="inset" side="right" className="absolute h-full" {...mobileProps}>')
    .replace('aria-label="Workspace"', 'aria-label="Menú principal" {...collapsedProps}')
    .replace('<WorkspaceNav />\n          <ProjectNav />', `{workspace.settings ? <WorkspaceNav items={workspace.settings} navigate={navigate} /> : <>
            <WorkspaceNav items={[workspace.home]} navigate={navigate} />
            <WorkspaceNav label="Workspace" items={workspace.workspaceRoutes} navigate={navigate} />
            {workspace.canListProjects && <ProjectNav workspace={workspace} search={() => run(() => setSearchOpen(true))} select={select} />}
            <WorkspaceNav label="Oficina" items={workspace.officeRoutes} navigate={navigate} />
          </>}
          <WorkspaceNav items={workspace.resources} navigate={navigate} />`)
    .replace('<SidebarHeader>', '<SidebarHeader {...collapsedProps}>').replace('<SidebarFooter>', '<SidebarFooter {...collapsedProps}>')
    .replace('<AccountMenu />', '<AccountMenu workspace={workspace} run={run} />')
    .replace('<Workbench workspaceName={workspace.name} />','<Workbench workspace={workspace} headerTrigger={headerTrigger} />');

  layout += `
function Layout({ workspace }: { workspace: Workspace }) {
  const { isMobile, open, openMobile, setOpenMobile } = useSidebar()
  const headerTrigger = useRef<HTMLButtonElement>(null)
  const pending = useRef<(() => void) | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const collapsedProps = !isMobile && !open ? { inert: true, "aria-hidden": true as const } : {}

  function run(action: () => void) {
    if (!isMobile || !openMobile) { action(); return }
    pending.current = action
    setOpenMobile(false)
  }
  const mobileProps = isMobile ? {
    onOpenChangeComplete(next: boolean) {
      if (next) return
      headerTrigger.current?.focus()
      const action = pending.current
      pending.current = null
      action?.()
    },
  } : {}
  const navigate = (view: string) => run(() => workspace.navigate(view))
  const select = (id: string) => run(() => workspace.openProject(id))

  return <>
${regionalSidebar}
      <ChatSearchDialog open={searchOpen} onOpenChange={setSearchOpen} threads={workspace.projects} onSelect={select}
        onList={workspace.canListProjects ? () => navigate("proyectos") : undefined} />
  </>
}
`;
  return imports + `import { FolderIcon, SearchIcon } from "lucide-react"
import { Notifications } from "@/moderno-notifications"
import { WorkspaceContent, WorkspaceRoutes, type Route, type Workspace } from "@/moderno-workspace"
import { ChatSearchDialog } from "./chat-search-dialog"

` + mark + workspaceNav + projectNav + account + workbench + layout;
}

const transforms = {
  'c-sidebar-1': adaptSidebar,
  'chat-search-dialog': source => source
    .replace('import { type ThreadRecord } from "./data"', 'import { type Project as ThreadRecord } from "@/moderno-workspace"\nimport { Button } from "@/components/ui/button"')
    .replace('  threads,\n  onSelect,', '  threads,\n  onSelect,\n  onList,')
    .replace('  threads: ThreadRecord[]', '  onList?: () => void\n  threads: ThreadRecord[]')
    .replace('        </ScrollArea>', `        </ScrollArea>
        {onList && <div className="p-2">
          <Button variant="ghost" onClick={() => { handleOpenChange(false); onList() }}>Ver todos los proyectos</Button>
        </div>}`)
    .replace('thread.title.toLowerCase().includes(term)', 'thread.search.includes(term)')
    .replace('query.trim().toLowerCase()', 'query.trim().toLowerCase().normalize("NFD").replace(/\\p{Diacritic}/gu,"")')
    .replaceAll('Search chats and projects','Buscar proyecto')
    .replace('Search chats','Buscar proyecto').replace('Find a conversation by title.', 'Busca por nombre, número o cliente.')
    .replace('No Matches','Sin resultados').replace('Try a different word from the chat title.','Prueba otra búsqueda.')
    .replace('} results','} resultados').replace('                Pinned','                Destacados').replace('                Recent','                Proyectos')
    .replace('lucide="MessageSquareIcon"','lucide="FolderIcon"').replace('>Enter</Kbd>','>Intro</Kbd>'),
};
