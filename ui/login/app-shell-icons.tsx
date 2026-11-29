import {
  BellIcon, CheckIcon, ChevronRightIcon, CreditCardIcon, FolderIcon, LogOutIcon,
  EllipsisIcon, MoreHorizontalIcon, PanelLeftIcon, SearchIcon, UserIcon, XIcon,
} from 'lucide-react';

const icons = { BellIcon, CheckIcon, ChevronRightIcon, CreditCardIcon, FolderIcon, LogOutIcon,
  EllipsisIcon, MoreHorizontalIcon, PanelLeftIcon, SearchIcon, UserIcon, XIcon };

export function IconPlaceholder({ lucide, className }: { lucide: keyof typeof icons, className?: string }) {
  const Icon = icons[lucide];
  return <Icon className={className} aria-hidden="true" />;
}
