// Bind verified ReUI Pro source to Moderno's router and records at build time.
import { createHash } from 'node:crypto';

export const sourceHashes = {
  'app-shell': '7ea398f86b57d5bf9d6a3c32f53352ae7f791ff532499d831caa9414c0a75294',
  'app-sidebar': 'ead7f5ce3e8035680ddf890c37c8579e69ef84f93b402afd83ce33b09b02181e',
  'app-header': 'ed4018b33e0a49f7723d6b9c0d8aa3c8bd94375938240b9a6832f1ade49ea918',
  'logo': 'c853bc70e8145ceebbdfd4ade374d58a7a70095ea7f5c2b41bae1e60604e5115',
  'nav-main': '37b874adb7259086df953a22d7225578305b6953ab069bca7f92beffb06dc61c',
  'nav-secondary': 'e78e8388061b22f6fb219d0bb87aab705b5f2e2a82910d5e35eb3cbff4096ff0',
  'search-form': '24035798330f1570b525a2e78b2db985acfdcd5073c7df126ec4c8104eeed58b',
  'c-input-group-4': 'd4e7736061664c9c48d0f125793d91a84ad627ce34e8dd8fb32776b1bfb9efcf',
  'c-sidebar-1': '32d8095081d9d1b8f21187b62f65aa0c8c5a9321f8bd6b5226730fc329a021a6',
  'c-sidebar-2': '425da53d7c68794171f996d470147808acfc33b73aba340faabd720c65c13e07',
};

function between(source, from, to, replacement = '') {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start + from.length);
  if (start < 0 || end < 0) throw Error('Cambió la estructura de ReUI: ' + from);
  return source.slice(0, start) + replacement + source.slice(end);
}

export function adapt(name, source) {
  if (createHash('sha256').update(source).digest('hex') !== sourceHashes[name]) {
    throw Error('Revisar la actualización de ReUI: ' + name);
  }
  return transforms[name](source);
}

function adaptShell(source) {
  const layout = source.slice(source.indexOf('      {/* Sidebar */}'), source.indexOf('    </SidebarProvider>'));
  const provider = source.replace('export function AppShell()', 'export function AppShell({ workspace }: { workspace: Workspace })')
    .replace('import { SidebarInset, SidebarProvider }', 'import { SidebarInset, SidebarProvider, useSidebar }')
    .replace('  return (', `  const projectMenu = Boolean(workspace.projectTools)
  return (`)
    .replace('    <SidebarProvider\n', '    <SidebarProvider\n      style={projectMenu ? undefined : { "--sidebar-width": "260px" } as CSSProperties}\n')
    .replace('className={cn(', 'className={projectMenu ? "relative h-dvh min-h-0 w-full overflow-hidden" : cn(')
    .replace(layout, `      <ShellContent workspace={workspace} projectMenu={projectMenu} />
`);
  const content = between(layout, '          <div className="grid auto-rows-min', '        </div>\n      </SidebarInset>')
    .replace('<div className="flex flex-1 flex-col gap-4 py-2 pr-4 pl-2">\n        </div>',
      '<WorkspaceContent className="flex flex-1 flex-col gap-4 py-2 pr-4 pl-2" mount={workspace.mountContent} />')
    .replace('<AppSidebar />', `{projectMenu && workspace.projectTools
        ? <ProjectSidebar workspace={workspace} navigation={workspace.projectTools} run={run} onBack={() => workspace.navigate("proyectos")} mobileProps={mobileProps} />
        : <AppSidebar workspace={workspace} run={run} requestSearch={requestSearch} mobileProps={mobileProps} />}`)
    .replace('<SidebarInset>', '<SidebarInset role="presentation" className="min-w-0">')
    .replace('<AppHeader />', '<AppHeader workspace={workspace} trigger={trigger} projectMenu={projectMenu} />');
  return `import { useEffect, useRef, useState, type CSSProperties } from "react"
import { WorkspaceContent, type Workspace } from "@/moderno-workspace"
import { ProjectSearchDialog } from "@/moderno-project-search"
import { ProjectSidebar } from "./c-sidebar-2"

` + provider + `
function ShellContent({ workspace, projectMenu }: {
  workspace: Workspace
  projectMenu: boolean
}) {
  const { isMobile, openMobile, setOpenMobile } = useSidebar()
  const trigger = useRef<HTMLButtonElement>(null)
  const pending = useRef<(() => void) | null>(null)
  const [searchScope, setSearchScope] = useState<string | null>(null)

  function run(action: () => void) {
    if (!isMobile || !openMobile) { action(); return }
    pending.current = action
    setOpenMobile(false)
  }

  const search = workspace.projectSearch
  function requestSearch() { if (search) run(() => setSearchScope(search.scope)) }

  useEffect(() => {
    if (searchScope !== null && searchScope !== search?.scope) setSearchScope(null)
  }, [search?.scope, searchScope])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!search || event.defaultPrevented || event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return
      event.preventDefault()
      requestSearch()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [search?.scope, isMobile, openMobile, setOpenMobile])

  const mobileProps = isMobile ? {
    onOpenChangeComplete(next: boolean) {
      if (next) return
      trigger.current?.focus()
      const action = pending.current
      pending.current = null
      action?.()
    },
  } : {}

  return <>
${content}
      {search && <ProjectSearchDialog key={search.scope} open={searchScope === search.scope} search={search}
        onOpenChange={open => setSearchScope(open ? search.scope : null)} />}
  </>
}
`;
}

function adaptSidebar(source) {
  return source.replace('  SidebarTrigger,','  SidebarTrigger,\n  useSidebar,')
    .replace('import { SearchForm } from "./search-form"\n', '')
    .replace('import { NavWorkspace } from "./nav-workspace"', `import { AccountMenu } from "./c-sidebar-1"
import { navItems, type RunAction, type Workspace } from "@/moderno-workspace"`)
    .replace('export function AppSidebar() {', `export function AppSidebar({ workspace, run, requestSearch, mobileProps }: {
  workspace: Workspace
  run: RunAction
  requestSearch: () => void
  mobileProps: { onOpenChangeComplete?: (open: boolean) => void }
}) {
  const { isMobile, open, openMobile } = useSidebar()
  const { home, main, secondary } = navItems(workspace, run, requestSearch)`)
    .replace('<Sidebar collapsible="icon" variant="floating">', '<Sidebar collapsible="icon" variant="floating" {...mobileProps}>')
    .replace('            ReUI\n', '            Moderno.app\n')
    .replace('<SidebarTrigger className=', `<SidebarTrigger aria-expanded={isMobile ? openMobile : open}
          aria-label={isMobile ? "Cerrar menú" : open ? "Comprimir menú lateral" : "Desplegar menú lateral"} className=`)
    .replace('<SidebarContent>', '<SidebarContent role="navigation" aria-label="Menú principal">')
    .replace('        <div className="py-2 pt-2">\n          <SearchForm />\n        </div>\n\n', '')
    .replace('<NavMain />', '<NavMain key={workspace.settings ? "settings" : "app"} home={home} items={main} label={workspace.settings ? "Ajustes" : "Workspace"} />')
    .replace('<NavSecondary />', '<NavSecondary items={secondary} />')
    .replace('<NavWorkspace />', '<AccountMenu account={workspace.account} commands={workspace.commands} run={run} />');
}

function adaptHeader(source) {
  return `import { type RefObject } from "react"
import { useSidebar } from "@/components/ui/sidebar"
import { OfficeBreadcrumb, type Workspace } from "@/moderno-workspace"

` + between(source, 'import {', 'import { SidebarTrigger')
    .replace('export function AppHeader() {', `export function AppHeader({ workspace, trigger, projectMenu }: {
  workspace: Workspace
  trigger: RefObject<HTMLButtonElement | null>
  projectMenu: boolean
}) {
  const { isMobile, open, openMobile } = useSidebar()
  const menuLabel = !projectMenu || isMobile ? "Abrir menú" : open ? "Comprimir menú lateral" : "Desplegar menú lateral"`)
    .replace('<header className=', '<header id="desktop-header" data-project-sidebar={projectMenu ? "" : undefined} data-office-header={workspace.officeTrail?.length ? "" : undefined} className=')
    .replace('<div className="flex items-center gap-2 pr-4 pl-2">', '<div data-header-leading className="flex min-w-0 items-center gap-2 pr-4 pl-2">')
    .replace('<SidebarTrigger className="-ml-1 flex opacity-60 hover:opacity-100 md:hidden" />',
      '<SidebarTrigger ref={trigger} aria-label={menuLabel} aria-expanded={projectMenu && !isMobile ? open : openMobile} className={projectMenu ? "-ml-1 flex" : "-ml-1 flex opacity-60 hover:opacity-100 md:hidden"} />')
    .replace(/<Breadcrumb>[\s\S]*?<\/Breadcrumb>/, '{workspace.officeTrail?.length ? <OfficeBreadcrumb trail={workspace.officeTrail} onNavigate={workspace.navigateCrumb} /> : null}')
    .replace('    </header>', '      <div data-reui-project-actions />\n    </header>');
}

function adaptProjectSidebar(source) {
  const rail = source.slice(source.indexOf('function RailNav()'), source.indexOf('// The ReUI mark,')).trim()
    .replace('function RailNav()', 'function RailNav({ section, tools, run }: NonNullable<Workspace["projectTools"]> & { run: RunAction })')
    .replace('>Platform<', '>Proyecto<')
    .replace('NAV.map((item) => (', 'tools.map((item) => {\n            const Icon = projectToolIcons[item.key]\n            const active = item.key === section\n            return (')
    .replace('key={item.id}', 'key={item.key}')
    .replace('render={<a href="#" />}\n                isActive={item.isActive}',
      'type="button"\n                isActive={active}\n                aria-current={active ? "page" : undefined}\n                aria-expanded={item.expanded}\n                aria-description={item.unread ? item.unread + " sin leer" : undefined}\n                onClick={() => run(item.open)}')
    .replace('{item.icon}', '<Icon aria-hidden="true" />')
    .replaceAll('item.badge', 'item.unread')
    .replace('          ))}', '            )\n          })}');
  const brand = source.slice(source.indexOf('function BrandMark('), source.indexOf('// The same collapsed-rail treatment')).trim()
    .replace(/      <svg[\s\S]*?<\/svg>/, '      <ArrowLeftIcon className="size-3" aria-hidden="true" />')
    .replace('function BrandButton()', 'function BrandButton({ onBack }: { onBack: () => void })')
    .replace('tooltip="ReUI Labs"\n          render={<a href="#" />}', 'tooltip="Volver a proyectos"\n          aria-label="Volver a proyectos"\n          type="button"\n          onClick={onBack}')
    .replace('>ReUI Labs<', '>Volver a proyectos<')
    .replace(/            <span className="text-sidebar-foreground\/70 truncate text-xs">\n              Production\n            <\/span>\n/, '');
  const sidebar = source.slice(source.indexOf('      <Sidebar collapsible='), source.indexOf('      <SidebarInset className=')).trim()
    .replace('className="absolute h-full"', 'className="absolute h-full" {...mobileProps}')
    .replace('<BrandButton />', `<BrandButton onBack={onBack} />
          <SidebarTrigger aria-label="Cerrar menú" className="absolute end-2 top-2 md:hidden" />`)
    .replace('aria-label="Primary"', 'aria-label="Herramientas del proyecto"')
    .replace('<RailNav />', '<RailNav {...navigation} run={run} />')
    .replace('<AccountButton />', '<AccountMenu account={workspace.account} commands={workspace.commands} run={run} compact={false} />')
    .replace('<SidebarRail />', '<SidebarRail aria-label="Alternar menú lateral" title="Alternar menú lateral" />');
  return `import { cn } from "cn"
import { ArrowLeftIcon } from "lucide-react"
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarRail, SidebarTrigger,
} from "@/components/ui/sidebar"
import { AccountMenu } from "./c-sidebar-1"
import { projectToolIcons, type RunAction, type Workspace } from "@/moderno-workspace"

${rail}

${brand}

export function ProjectSidebar({ workspace, navigation, run, onBack, mobileProps }: {
  workspace: Workspace
  navigation: NonNullable<Workspace["projectTools"]>
  run: RunAction
  onBack: () => void
  mobileProps: { onOpenChangeComplete?: (open: boolean) => void }
}) {
  return (
    ${sidebar}
  )
}
`;
}

function adaptAccount(source) {
  const account = source.slice(source.indexOf('function AccountMenu()'), source.indexOf('// One run in the deployment list.'));
  return `import { PlugIcon, SettingsIcon } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { IconPlaceholder } from "@/app/(create)/components/icon-placeholder"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import { type RunAction, type Workspace } from "@/moderno-workspace"

` + account.replace('function AccountMenu()', 'export function AccountMenu({ account, commands, run, compact = true }: { account: Workspace["account"]; commands: Workspace["commands"]; run: RunAction; compact?: boolean })')
    .replace('size="lg"', 'size="lg" aria-label="Perfil"')
    .replace('<Avatar>', '<Avatar className={compact ? "group-data-[collapsible=icon]:size-6 group-data-[collapsible=icon]:shrink-0" : undefined}>')
    .replace('<AvatarImage src="https://github.com/shadcn.png" alt="" />', '<AvatarImage src={account.avatar || undefined} alt="" />')
    .replace('<AvatarFallback>NR</AvatarFallback>', '<AvatarFallback>{account.initials}</AvatarFallback>')
    .replaceAll('Nadia Rahman', '{account.name}')
    .replace('nadia@reui.io', '{account.email}')
    .replace('className="grid min-w-0 flex-1 text-left leading-tight"', 'className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden"')
    .replace('className="ml-auto opacity-60"', 'className="ml-auto opacity-60 group-data-[collapsible=icon]:hidden"')
    .replace(/<DropdownMenuItem>([\s\S]*?)<\/DropdownMenuItem>/g, item => {
      const labels = { Profile: 'Perfil', Billing: 'Facturación', Notifications: 'Notificaciones', 'Sign out': 'Cerrar sesión' };
      const [original, label] = Object.entries(labels).find(([name]) => item.includes('\n                ' + name + '\n')) ?? [];
      if (!original) throw Error('Cambió el perfil de ReUI');
      const control = item.replace('<DropdownMenuItem>', '<DropdownMenuItem onClick={() => { const action = commands.find(command => command.label === "' + label + '"); if (action) run(action.run) }}>')
        .replace('\n                ' + original + '\n', '\n                ' + label + '\n')
        .replace(/                <DropdownMenuShortcut>.*<\/DropdownMenuShortcut>\n/, '');
      if (original === 'Profile') return control + `
              {commands.filter(command => command.label === "Integraciones").map(command => (
                <DropdownMenuItem key={command.label} aria-current={command.current ? "page" : undefined} onClick={() => run(command.run)}>
                  <PlugIcon aria-hidden="true" />
                  {command.label}
                </DropdownMenuItem>
              ))}`;
      if (original !== 'Billing') return control;
      return '{commands.some(command => command.label === "Facturación") && (' + control + ')}\n              <DropdownMenuItem onClick={() => { const action = commands.find(command => command.label === "Ajustes"); if (action) run(action.run) }}>\n                <SettingsIcon aria-hidden="true" />\n                Ajustes\n              </DropdownMenuItem>';
    });
}

function adaptMain(source) {
  return source.replace('import { useState }', 'import { useEffect, useState }')
    .replace('import { NAV_MAIN, type NavChild, type NavItem } from "./data"', `import { type NavChild, type NavItem } from "@/moderno-workspace"
import { SearchForm } from "./search-form"`)
    .replace('<SidebarMenuSubButton render={<a href="#" />} isActive={child.isActive}>',
      '<SidebarMenuSubButton render={<button type="button" />} className="w-full" data-desktop-view={child.id} isActive={child.isActive} aria-current={child.isActive ? "page" : undefined} onClick={child.activate}>')
    .replace('<DropdownMenuItem key={child.id} render={<a href="#" />}>',
      '<DropdownMenuItem key={child.id} onClick={child.activate} aria-current={child.isActive ? "page" : undefined}>')
    .replace('function NavSubMenu({ id, children }: { id: string; children: NavChild[] })',
      'function NavSubMenu({ id, children, search }: { id: string; children: NavChild[]; search?: () => void })')
    .replace('      {children.map((child) => (', `      {search && <SidebarMenuSubItem><SearchForm onRequest={search} /></SidebarMenuSubItem>}
      {children.map((child) => (`)
    .replace('            {item.children.map((child) => (', `            {item.search && (
              <DropdownMenuItem onClick={item.search}>
                <IconPlaceholder lucide="SearchIcon" tabler="IconSearch" hugeicons="Search01Icon" phosphor="MagnifyingGlassIcon" remixicon="RiSearchLine" aria-hidden="true" />
                Buscar proyecto
              </DropdownMenuItem>
            )}
            {item.children.map((child) => (`)
    .replace('<NavSubMenu id={item.id} children={item.children} />',
      '<NavSubMenu id={item.id} children={item.children} search={item.search} />')
    .replace('const { state } = useSidebar()', 'const { state, isMobile } = useSidebar()')
    .replace('useState(() => item.children.some((c) => c.isActive))', 'useState(() => item.id === "proyectos" || item.children.some(c => c.isActive))')
    .replaceAll('<SidebarMenuItem>\n      {/* Sidebar */}', '<SidebarMenuItem className={item.id === "oficina" ? "mt-2" : undefined}>\n      {/* Sidebar */}')
    .replace('  return state === "collapsed" ? (', `  const active = item.children.some(child => child.isActive)
  useEffect(() => { if (active) setOpen(true) }, [active])

  return !isMobile && state === "collapsed" ? (`)
    .replace('        render={<a href="#" />}\n', '        data-desktop-view={item.id}\n        aria-current={item.isActive ? "page" : undefined}\n        onClick={item.activate}\n')
    .replace('<SidebarMenuBadge>', '<SidebarMenuBadge aria-label={item.badge + " sin leer"}>')
    .replace('export function NavMain()', 'export function NavMain({ items, label, home }: { items: NavItem[]; label: string; home?: NavItem })')
    .replace('    <SidebarGroup>\n      {/* Sidebar */}', '    <SidebarGroup>\n      {home && <SidebarMenu><LeafNavItem item={home} /></SidebarMenu>}\n      {/* Sidebar */}')
    .replace('        Platform\n', '        {label}\n')
    .replace('NAV_MAIN.map', 'items.map');
}

function adaptSearch(source) {
  const start = source.indexOf('  return (\n');
  const end = source.indexOf('      <Dialog open', start);
  if (start < 0 || end < 0) throw Error('Cambió el activador de búsqueda de ReUI');
  const trigger = source.slice(start, end)
    .replace('<form {...props}>', '<div>')
    .replace('id="search"', 'aria-label="Buscar proyecto" aria-haspopup="dialog"')
    .replace('onClick={() => setOpen(true)}', 'onClick={onRequest}')
    .replace('Search...', 'Buscar proyecto')
    .replace(/          <Kbd[^>]*>[\s\S]*?<\/Kbd>\n/, '');
  return `import { Button } from "@/components/ui/button"
import { SidebarGroup, SidebarGroupContent } from "@/components/ui/sidebar"
import { IconPlaceholder } from "@/app/(create)/components/icon-placeholder"

export function SearchForm({ onRequest }: { onRequest: () => void }) {
${trigger}    </div>
  )
}
`;
}

function adaptProjectSearchInput(source) {
  return `import type { KeyboardEventHandler, RefObject } from "react"
` + source
    .replace('  InputGroupAddon,', '  InputGroupAddon,\n  InputGroupButton,')
    .replace('export function Pattern()', `export function ProjectSearchInput({ input, value, resultsId, onChange, onClear, onKeyDown }: {
  input: RefObject<HTMLInputElement | null>
  value: string
  resultsId: string
  onChange: (value: string) => void
  onClear: () => void
  onKeyDown: KeyboardEventHandler<HTMLInputElement>
})`)
    .replace('className="max-w-xs"', 'className="min-w-0 flex-1"')
    .replace('            remixicon="RiSearchLine"', '            remixicon="RiSearchLine"\n            aria-hidden="true"')
    .replace('<InputGroupInput placeholder="Search..." />', `<InputGroupInput ref={input} inputMode="search" autoComplete="off" placeholder="Nombre, referencia o cliente…"
          className="focus-visible:outline-none! focus-visible:shadow-none!"
          aria-label="Buscar proyecto" aria-controls={resultsId} value={value}
          onChange={event => onChange(event.currentTarget.value)} onKeyDown={onKeyDown} />
        {value && <InputGroupAddon align="inline-end">
          <InputGroupButton type="button" size="icon-xs" aria-label="Limpiar búsqueda" onClick={onClear}>
            <IconPlaceholder lucide="XIcon" tabler="IconX" hugeicons="Cancel01Icon" phosphor="XIcon" remixicon="RiCloseLine" aria-hidden="true" />
          </InputGroupButton>
        </InputGroupAddon>}`);
}

const transforms = {
  'app-shell': adaptShell,
  'app-sidebar': adaptSidebar,
  'app-header': adaptHeader,
  'nav-main': adaptMain,
  'nav-secondary': source => source
    .replace('import { NAV_SECONDARY, type SecondaryItem } from "./data"', 'import { type NavItem } from "@/moderno-workspace"')
    .replace('item: SecondaryItem', 'item: NavItem')
    .replace('render={<a href="#" />}', 'data-desktop-view={item.id} aria-current={item.isActive ? "page" : undefined} isActive={item.isActive} onClick={item.activate}')
    .replace('export function NavSecondary()', 'export function NavSecondary({ items }: { items: NavItem[] })')
    .replace('NAV_SECONDARY.map', 'items.map'),
  'search-form': adaptSearch,
  'c-input-group-4': adaptProjectSearchInput,
  'logo': source => 'import { Marks } from "@/moderno-workspace"\n' + between(source, '        <svg', '      </ItemMedia>', '        <Marks size="size-4" />\n')
    .replace('bg-primary text-primary-foreground', 'bg-sidebar-accent'),
  'c-sidebar-1': adaptAccount,
  'c-sidebar-2': adaptProjectSidebar,
};
