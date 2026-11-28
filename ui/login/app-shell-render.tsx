import { renderToStaticMarkup } from 'react-dom/server';
import * as Lucide from 'lucide-react';
import { Button } from './vendor/components/ui/button';
import { Item } from './vendor/components/ui/item';
import { Input } from './vendor/components/ui/input';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarProvider, SidebarSeparator,
} from './vendor/components/ui/sidebar';

const menuRow = 'hover:bg-foreground/5 data-active:bg-foreground/10 data-active:hover:bg-foreground/12';
const parts = {
  sidebar: <Sidebar collapsible="none" className="h-full w-full" />,
  sidebarHeader: <SidebarHeader className="gap-2" />,
  brand: <span className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight" />,
  brandSymbol: <Item className="p-0 border-border bg-background text-foreground flex size-8 shrink-0 items-center justify-center border" />,
  content: <SidebarContent />,
  footer: <SidebarFooter className="gap-2" />,
  menu: <SidebarMenu className="gap-0.5" />,
  label: <SidebarGroupLabel />,
  row: <SidebarMenuButton className={menuRow} />,
  account: <SidebarMenuButton size="lg" className={menuRow} />,
  badge: <SidebarMenuBadge />,
  separator: <SidebarSeparator className="mx-0 my-1" />,
  toggle: <Button variant="ghost" size="icon-sm"><Lucide.PanelLeftIcon aria-hidden="true" /></Button>,
  mobileToggle: <Button variant="ghost" size="icon-sm"><Lucide.MenuIcon aria-hidden="true" /></Button>,
  add: <Button variant="ghost" size="icon-xs"><Lucide.PlusIcon aria-hidden="true" /></Button>,
  clear: <Button variant="ghost" size="icon-xs"><Lucide.XIcon aria-hidden="true" /></Button>,
  input: <Input type="search" />,
  siteHeader: <div className="bg-background after:from-background relative z-10 flex h-12 shrink-0 items-center gap-2 px-3 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-6 after:bg-gradient-to-b after:to-transparent sm:px-4 md:h-14" />,
  mobileHeader: <div className="bg-background sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b px-3 sm:px-4" />,
};

console.log(renderToStaticMarkup(
  <SidebarProvider>{Object.entries(parts).map(([name, element]) => <div key={name} data-shell-part={name}>{element}</div>)}</SidebarProvider>,
));
