import { CheckIcon, ChevronRightIcon, FolderIcon, MenuIcon, MoreHorizontalIcon, PanelRightIcon, PlusIcon, SearchIcon, XIcon } from 'lucide-react';

const icons = { CheckIcon, ChevronRightIcon, FolderIcon, MenuIcon, MoreHorizontalIcon, PanelRightIcon, PlusIcon, SearchIcon, XIcon };

export function IconPlaceholder({ lucide, className }: { lucide: keyof typeof icons, className?: string }) {
  const Icon = icons[lucide];
  return <Icon className={className} aria-hidden="true" />;
}
