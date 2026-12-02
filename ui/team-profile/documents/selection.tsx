import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../vendor/reui/select';

type Option = { value: string; label: string };
export function Choice({ id, label, value, options, onChange, container }: {
  id?: string; label: string; value: string; options: Option[]; onChange: (value: string) => void; container: HTMLElement;
}) {
  return (
    <Select items={options} value={value} onValueChange={next => { if (next !== null) onChange(next); }}>
      <SelectTrigger id={id} aria-label={label} size="sm" className={id ? 'h-auto min-h-8 w-full text-start whitespace-normal *:data-[slot=select-value]:line-clamp-none' : 'max-w-full'}>
        <SelectValue className={id ? 'min-w-0 wrap-anywhere' : undefined} placeholder={options.find(option => option.value === '')?.label ?? label} />
      </SelectTrigger>
      <SelectContent container={container} alignItemWithTrigger={!id}>
        {options.map(option => <SelectItem key={option.value} value={option.value} className={id ? '[&>.cn-select-item-text]:shrink [&>.cn-select-item-text]:whitespace-normal' : undefined}>
          {option.label}
        </SelectItem>)}
      </SelectContent>
    </Select>
  );
}
