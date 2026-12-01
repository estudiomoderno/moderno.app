import { createContext, useContext, type ComponentProps } from 'react';
import { DropdownMenuContent as Menu } from '../../vendor/reui/dropdown-menu';
import { PopoverContent as Popover } from '../../vendor/reui/popover';
import { TooltipContent as Tooltip } from '../../vendor/reui/tooltip';

export * from '../../vendor/reui/dropdown-menu';
export * from '../../vendor/reui/popover';
export * from '../../vendor/reui/tooltip';

export const EditorPortals = createContext<HTMLElement | undefined>(undefined);
export function DropdownMenuContent(props: ComponentProps<typeof Menu>) {
  return <Menu container={useContext(EditorPortals)} {...props} />;
}
export function PopoverContent(props: ComponentProps<typeof Popover>) {
  return <Popover container={useContext(EditorPortals)} {...props} />;
}
export function TooltipContent(props: ComponentProps<typeof Tooltip>) {
  return <Tooltip container={useContext(EditorPortals)} {...props} />;
}
