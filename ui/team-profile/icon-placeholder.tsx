import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  ArrowLeftToLineIcon,
  ArrowRightIcon,
  ArrowRightToLineIcon,
  ArrowUpIcon,
  CalendarIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  ChevronsUpDownIcon,
  CircleAlertIcon,
  CirclePlusIcon,
  CloudUploadIcon,
  CopyIcon,
  CornerDownRightIcon,
  EllipsisVerticalIcon,
  FolderPlusIcon,
  GripHorizontalIcon,
  GripVerticalIcon,
  LayersIcon,
  ListFilterIcon,
  ListFilterPlusIcon,
  Loader2Icon,
  LoaderCircleIcon,
  MinusIcon,
  MoreHorizontalIcon,
  PinOffIcon,
  PlusIcon,
  RefreshCwIcon,
  RepeatIcon,
  RotateCwIcon,
  Settings2Icon,
  SlidersHorizontalIcon,
  Trash2Icon,
  UngroupIcon,
  XIcon,
} from "lucide-react"

const LUCIDE_ICONS = {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  ArrowLeftToLineIcon,
  ArrowRightIcon,
  ArrowRightToLineIcon,
  ArrowUpIcon,
  CalendarIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  ChevronsUpDownIcon,
  CircleAlertIcon,
  CirclePlusIcon,
  CloudUploadIcon,
  CopyIcon,
  CornerDownRightIcon,
  EllipsisVerticalIcon,
  FolderPlusIcon,
  GripHorizontalIcon,
  GripVerticalIcon,
  LayersIcon,
  ListFilterIcon,
  ListFilterPlusIcon,
  Loader2Icon,
  LoaderCircleIcon,
  MinusIcon,
  MoreHorizontalIcon,
  PinOffIcon,
  PlusIcon,
  RefreshCwIcon,
  RepeatIcon,
  RotateCwIcon,
  Settings2Icon,
  SlidersHorizontalIcon,
  Trash2Icon,
  UngroupIcon,
  XIcon,
}

// ReUI's registry supports several icon libraries. This bundle selects Lucide
// and keeps every icon requested by the exact DataGrid/Filters composition.
export function IconPlaceholder({
  lucide,
  className,
  "data-icon": dataIcon,
}: {
  lucide: keyof typeof LUCIDE_ICONS
  className?: string
  tabler?: string
  hugeicons?: string
  phosphor?: string
  remixicon?: string
  "data-icon"?: string
}) {
  const Icon = LUCIDE_ICONS[lucide]
  return <Icon aria-hidden="true" className={className} data-icon={dataIcon} />
}
