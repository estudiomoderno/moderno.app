import { ArrowLeftIcon, CheckIcon, ChevronDownIcon, ChevronUpIcon, CircleCheckIcon, Loader2Icon, PlusIcon, RocketIcon, XIcon } from 'lucide-react';
import type { LucideProps } from 'lucide-react';

const icons = { ArrowLeftIcon, CheckIcon, ChevronDownIcon, ChevronUpIcon, CircleCheckIcon, Loader2Icon, PlusIcon, RocketIcon, XIcon };

export function IconPlaceholder({ lucide, ...props }: LucideProps & {
  lucide: keyof typeof icons;
  tabler?: string;
  hugeicons?: string;
  phosphor?: string;
  remixicon?: string;
}) {
  const { tabler, hugeicons, phosphor, remixicon, ...svgProps } = props;
  const Icon = icons[lucide];
  return <Icon {...svgProps} />;
}
