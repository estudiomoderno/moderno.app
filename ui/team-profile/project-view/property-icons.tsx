import { InfoIcon, CheckIcon, PencilIcon, XIcon } from 'lucide-react'
const icons = { InfoIcon, CheckIcon, PencilIcon, XIcon }
export function IconPlaceholder({ lucide, className }: {
  lucide: keyof typeof icons; className?: string; tabler?: string; hugeicons?: string; phosphor?: string; remixicon?: string; 'aria-hidden'?: boolean | 'true'
}) {
  const Icon = icons[lucide]
  return <Icon className={className} aria-hidden="true" />
}
