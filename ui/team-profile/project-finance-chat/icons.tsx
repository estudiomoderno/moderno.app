import { ArrowDownIcon, CalendarIcon, DownloadIcon, EyeIcon, FilesIcon, MoreHorizontalIcon, ReceiptTextIcon, ShieldCheckIcon, WalletIcon } from "lucide-react"
import type { ComponentProps } from "react"
import { IconPlaceholder as SharedIcon } from "../icon-placeholder"

const icons = { ArrowDownIcon, CalendarIcon, DownloadIcon, EyeIcon, FilesIcon, MoreHorizontalIcon, ReceiptTextIcon, ShieldCheckIcon, WalletIcon }
export function IconPlaceholder({ lucide, tabler, hugeicons, phosphor, remixicon, ...props }:
  ComponentProps<typeof ArrowDownIcon> & { lucide: string; tabler?: string; hugeicons?: string; phosphor?: string; remixicon?: string }) {
  const Icon = icons[lucide as keyof typeof icons]
  return Icon ? <Icon {...props} /> : <SharedIcon lucide={lucide as ComponentProps<typeof SharedIcon>["lucide"]} {...props} />
}
