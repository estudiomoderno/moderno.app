// Adapt the licensed registry sources in a temporary directory. The original
// block owns layout, responsive behavior, motion and its interactive primitives.
import { createHash } from 'node:crypto';

export const sourceHashes = {
  'app-shell': 'd3b8a3f0dbbb28bec6943668ce66291640c99fbb29dc627b6827b49693c89fc4',
  'thread-sidebar': '3526fe00643c70f164e2958e57663a5feaec70df02d247ea4da3874fd79b3e75',
  'site-header': 'c265ff2c22e6549de27ace7c0d6b4d6b286a1461f1246e46024f72afd1d72d81',
  'nav-user': 'b8208762ec0c79077f26a2ab9ab7884e1ade012c23e367b6a244ff6f36f02b75',
  'mobile-header': '3ca480d40656e4e7eeb6f5a1ffb5351ff8e540b8535b7a73f0ca7e946ca95fff',
  'chat-search-dialog': 'd9c5e5a91538b573bf8611716a87733ac4fb83c2b8caf4cfddf3e71612fd5793',
  'reui-mark': '377d170cadf9f4930c5dd693fb6c790a744795ed6ddeaf3a7fb5eb25551c3d8f',
};

function between(source, from, to, replacement = '', startAt = 0) {
  const start = source.indexOf(from, startAt);
  const end = source.indexOf(to, Math.max(start, 0) + from.length);
  if (start < 0 || end < 0) throw Error('Cambió la estructura del bloque ReUI: ' + from);
  return source.slice(0,start) + replacement + source.slice(end);
}

export function adapt(name, source) {
  if (createHash('sha256').update(source).digest('hex') !== sourceHashes[name]) {
    throw Error('Revisar la actualización de @reui/app-shell-21: ' + name);
  }
  return transforms[name](source);
}

const transforms = {
  'app-shell': source => {
    source = between(source, 'import { ContentSkeleton }', 'import { MobileHeader }',
      'import { WorkspaceContent, type Workspace } from "@/moderno-workspace"\n');
    source = source.replace('export function AppShell()', 'export function AppShell({ workspace }: { workspace: Workspace })');
    source = between(source, '  const [threads,', '  const [mobileNavOpen');
    source = between(source, '  const activeThread =', '  /** In the sheet', `  const { title, projects: threads, projectId } = workspace

  function handleSelectThread(id: string) {
    setMobileNavOpen(false)
    workspace.openProject(id)
  }

  function handleNavigate(view: string) {
    setMobileNavOpen(false)
    workspace.navigate(view)
  }

  function handleOpenNotifications() {
    if (!mobileNavOpen) { workspace.openNotifications(); return }
    pendingNotifications.current = true
    setMobileNavOpen(false)
  }

  function handleOpenSearch() {
    setMobileNavOpen(false)
    setSearchOpen(true)
  }

`);
    source = source.replace('  const [sidebarOpen,', '  const pendingNotifications = useRef(false)\n  const [sidebarOpen,');
    source = source.replaceAll('onOpenSearch={() => setSearchOpen(true)}', 'onOpenSearch={handleOpenSearch}');
    source = source.replaceAll('onNewChat={handleNewChat}', 'onOpenNotifications={handleOpenNotifications}');
    source = between(source, '              <MobileHeader', '              {main}', '              <MobileHeader />\n');
    source = source.replace('<Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>',
      `<Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen} onOpenChangeComplete={open => {
            if (!open && pendingNotifications.current) {
              pendingNotifications.current = false
              workspace.openNotifications()
            }
          }}>`);
    const sidebar = source.indexOf('            {/* One mounted panel');
    const separator = source.indexOf('            {/* One hairline divider:');
    const content = source.indexOf('            <ResizablePanel minSize={360}');
    const end = source.indexOf('          </ResizablePanelGroup>',content);
    if (sidebar < 0 || separator < sidebar || content < separator || end < content) throw Error('Cambió la disposición de ReUI');
    source = source.slice(0,sidebar)+source.slice(content,end)+'\n'+source.slice(separator,content)+source.slice(sidebar,separator)+source.slice(end);
    source = source.replaceAll('data-panel]:first-child','data-panel]:last-child').replace('side="left"','side="right"');
    source = source.replaceAll(/      threads=\{threads\}\n      activeId=\{activeThreadId\}\n      activeWorkspaceId=\{activeWorkspaceId\}/g,
      '      workspace={workspace}\n      onNavigate={handleNavigate}\n      activeId={projectId}');
    source = source.replaceAll(/      onTogglePin=\{handleTogglePin\}\n      onSelectWorkspace=\{setActiveWorkspaceId\}\n/g, '');
    source = between(source, '        modelId={modelId}', '      />\n', '');
    source = between(source, '      <main className=', '    </div>\n  )', '      <WorkspaceContent mount={workspace.mountContent} />\n');
    return source
      .replace('inert={!sidebarOpen}', 'inert={!sidebarOpen} aria-hidden={!sidebarOpen}')
      .replace('inert={sidebarOpen}', 'inert={sidebarOpen} aria-hidden={sidebarOpen}')
      .replace('<SheetTitle>Chats</SheetTitle>', '<SheetTitle>Navegación</SheetTitle>')
      .replace('Switch between your conversations.', 'Abre una sección o un proyecto del estudio.')
      .replace('title="Drag to resize. Click to collapse."', 'title="Arrastra para ajustar el ancho. Pulsa para plegar o desplegar." aria-label="Ancho del menú lateral"')
      .replace('          onSelect={handleSelectThread}\n        />', '          onSelect={handleSelectThread}\n          onList={workspace.canListProjects ? () => handleNavigate("proyectos") : undefined}\n        />');
  },
  'site-header': source => {
    const start = source.indexOf('    <header className=');
    const end = source.indexOf('      {/* A filled variant', start);
    const heading = source.slice(start,end).replace('<header className=', '<header id="desktop-header" className=');
    return `export function SiteHeader({ title }: { title: string }) {
  return (
${heading}      <div data-reui-project-actions />
      <div className="desktop-actions" data-reui-app-actions />
    </header>
  )
}
`;
  },
  'mobile-header': source => {
    source = between(source, 'export function MobileHeader({', '  return (', 'export function MobileHeader() {\n');
    return between(source, '      <span className="min-w-0 flex-1', '    </div>')
      .replace('aria-label="Open chats"', 'aria-label="Abrir menú"');
  },
  'thread-sidebar': source => {
    const title = source.slice(source.indexOf('function ThreadTitle'),source.indexOf('function RailThreadMenu'));
    const part = source.slice(source.indexOf('  if (collapsed) {',source.indexOf('export function ThreadSidebar')));
    const railHeader = part.slice(0,part.indexOf('        <SidebarContent'))
      .replaceAll('Expand sidebar','Desplegar menú lateral')
      .replaceAll('PanelLeftIcon','PanelRightIcon')
      .replace('</SidebarHeader>', '<Notifications count={workspace.unread} onOpen={onOpenNotifications} />\n        </SidebarHeader>');
    const expandedStart = part.indexOf('  return (\n    <Sidebar collapsible=');
    const header = part.slice(expandedStart,part.indexOf('      {/* Two equal tabs:',expandedStart));
    const expandedHeader = between(header,'          <span className="min-w-0 flex-1','          <Button\n            variant="ghost"\n            size="icon-sm"\n            aria-label={isMobile',
      '          <span className="flex-1" aria-hidden="true" />\n          <Notifications count={workspace.unread} onOpen={onOpenNotifications} />\n')
      .replaceAll('PanelLeftIcon','PanelRightIcon')
      .replace('isMobile ? "Close chats" : "Collapse sidebar"','isMobile ? "Cerrar menú" : "Comprimir menú lateral"');
    const classes = [...part.matchAll(/className="(hover:bg-foreground\/5 data-active:bg-foreground\/10 data-active:hover:bg-foreground\/12[^"]*)"/g)];
    const railClass = classes[0][1];
    const rowClass = classes.find(match=>match[1].endsWith('bg-foreground/12'))[1];
    return `"use client"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Sidebar, SidebarContent, SidebarHeader, SidebarFooter, SidebarGroup, SidebarGroupLabel,
  SidebarGroupContent, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar"
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { FolderIcon, SearchIcon } from "lucide-react"
import { IconPlaceholder } from "@/app/(create)/components/icon-placeholder"
import { Notifications } from "@/moderno-notifications"
import { NavUser } from "./nav-user"
import { ReuiMark } from "./reui-mark"
import { WorkspaceRoutes, type Workspace } from "@/moderno-workspace"

const rowClass = ${JSON.stringify(rowClass)}
const railClass = ${JSON.stringify(railClass)}
${title}
function RecentProjects({ workspace, onSelect, rowClass }: {
  workspace: Workspace; onSelect: (id: string) => void; rowClass: string
}) {
  return <DropdownMenu>
    <DropdownMenuTrigger render={<SidebarMenuButton tooltip="Recientes" aria-label="Recientes" className={rowClass} />}>
      <FolderIcon aria-hidden="true" /><span>Recientes</span>
    </DropdownMenuTrigger>
    <DropdownMenuContent side="left" align="start" className="w-64 [&_[data-slot=dropdown-menu-item]]:gap-3 [&_[data-slot=dropdown-menu-item]]:py-2">
      {workspace.recent.map(project => <DropdownMenuItem key={project.id} onClick={() => onSelect(project.id)}>{project.title}</DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>
}

export function ThreadSidebar({ collapsed = false, workspace, activeId, onSelect, onNavigate, onOpenNotifications, onToggle, onOpenSearch }: {
  collapsed?: boolean; workspace: Workspace; activeId: string; onSelect: (id: string) => void;
  onNavigate: (view: string) => void; onOpenNotifications: () => void; onToggle: () => void; onOpenSearch: () => void
}) {
  const { isMobile } = useSidebar()
  const itemClass = collapsed ? railClass : rowClass
  const routes = (items: Workspace['workspaceRoutes'], className = itemClass) =>
    <WorkspaceRoutes routes={items} collapsed={collapsed} rowClass={className} navigate={onNavigate} />
  const navigation = <SidebarContent>
    {workspace.settings ? (
      <SidebarMenu className="gap-0.5 px-2">{routes(workspace.settings)}</SidebarMenu>
    ) : (
      <>
        <SidebarMenu className="gap-0.5 px-2 pt-2">{routes([workspace.home])}</SidebarMenu>
        <SidebarGroup className="pt-4">
          {!collapsed && <SidebarGroupLabel>Workspace</SidebarGroupLabel>}
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">{routes(workspace.workspaceRoutes)}</SidebarMenu>
          </SidebarGroupContent>
          {!collapsed && workspace.canListProjects && <SidebarGroupLabel>Proyectos</SidebarGroupLabel>}
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {workspace.canListProjects &&
                <SidebarMenuItem>
                  <SidebarMenuButton tooltip={collapsed ? "Buscar proyecto" : undefined} aria-label="Buscar proyecto" onClick={onOpenSearch} className={itemClass}>
                    <SearchIcon aria-hidden="true" /><span>Buscar proyecto</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              }
              {collapsed && workspace.recent.length > 0 && <SidebarMenuItem><RecentProjects workspace={workspace} onSelect={onSelect} rowClass={railClass} /></SidebarMenuItem>}
            </SidebarMenu>
          </SidebarGroupContent>
          {!collapsed && workspace.canListProjects && <>
            <SidebarGroupLabel>Recientes</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {workspace.recent.map(project => <SidebarMenuItem key={project.id} className="group/row">
                  <SidebarMenuButton isActive={project.id === activeId} className={rowClass} onClick={() => onSelect(project.id)} aria-label={project.title}>
                    <FolderIcon aria-hidden="true" /><ThreadTitle title={project.title} />
                  </SidebarMenuButton>
                </SidebarMenuItem>)}
              </SidebarMenu>
            </SidebarGroupContent>
          </>}
        </SidebarGroup>
        <SidebarGroup className="pt-4">
          {!collapsed && <SidebarGroupLabel>Oficina</SidebarGroupLabel>}
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">{routes(workspace.officeRoutes)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </>
    )}
    <SidebarMenu className="gap-0.5 px-2 pt-4">
      {routes(workspace.resources, collapsed ? railClass : "text-muted-foreground hover:text-foreground " + rowClass)}
    </SidebarMenu>
  </SidebarContent>
${railHeader}        {navigation}
        <SidebarFooter className="gap-1 px-2 pb-3">
          <NavUser collapsed workspace={workspace} />
        </SidebarFooter>
      </Sidebar>
    )
  }
${expandedHeader}      {navigation}
      <SidebarFooter className="gap-2">
        <NavUser workspace={workspace} />
      </SidebarFooter>
    </Sidebar>
  )
}
`;
  },
  'nav-user': source => {
    const layout = source.slice(source.indexOf('  // Rail mode:',source.indexOf('export function NavUser')));
    return `"use client"
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel } from "@/components/ui/dropdown-menu"
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton, useSidebar } from "@/components/ui/sidebar"
import { IconPlaceholder } from "@/app/(create)/components/icon-placeholder"
import { type Workspace } from "@/moderno-workspace"
import { ReuiMark } from "./reui-mark"

function WorkspaceMenuContent({ workspace, isMobile }: { workspace: Workspace; isMobile: boolean }) {
  return <DropdownMenuContent side={isMobile ? "bottom" : "left"} align="end" className="w-56">
    <DropdownMenuGroup>
      <DropdownMenuLabel>{workspace.account.name}</DropdownMenuLabel>
      {workspace.commands.map(({ label, run }) => <DropdownMenuItem key={label} onClick={run}>{label}</DropdownMenuItem>)}
    </DropdownMenuGroup>
  </DropdownMenuContent>
}

export function NavUser({ collapsed = false, workspace }: { collapsed?: boolean; workspace: Workspace }) {
  const { isMobile } = useSidebar()
  const account = workspace.account
${layout
      .replaceAll('ACCOUNT.', 'account.')
      .replaceAll('activeWorkspace.name','account.study').replaceAll('activeWorkspace.tier','account.plan')
      .replaceAll('Account and workspace menu','Perfil').replaceAll('Open workspace menu','Perfil')
      .replace(/<WorkspaceAvatar[^>]*\/>/g, '<ReuiMark className="block size-3!" />')
      .replaceAll(/activeWorkspaceId=\{activeWorkspaceId\}\s*onSelectWorkspace=\{onSelectWorkspace\}/g, 'workspace={workspace}')}
`;
  },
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
  'reui-mark': source => between(source, '        <svg', '      </ItemMedia>',
    `        <img className="size-3 object-contain dark:hidden" src="/brand/moderno_app_simbolo_negro.svg?v=36747" alt="" />
        <img className="size-3 object-contain hidden dark:block" src="/brand/moderno_app_simbolo_blanco.svg?v=36747" alt="" />
`),
};
