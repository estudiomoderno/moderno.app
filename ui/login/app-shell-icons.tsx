import * as Lucide from 'lucide-react';

export function IconPlaceholder({ lucide, ...props }: { lucide: keyof typeof Lucide, className?: string }) {
  const Icon = Lucide[lucide] as typeof Lucide.MenuIcon;
  return <Icon className={props.className} aria-hidden="true" />;
}
