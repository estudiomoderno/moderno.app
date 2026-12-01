import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../vendor/reui/select';

type Option = { value: string; label: string };
export function Choice({ label, value, options, onChange, container }: {
  label: string; value: string; options: Option[]; onChange: (value: string) => void; container: HTMLElement;
}) {
  return (
    <Select value={value} onValueChange={next => { if (next !== null) onChange(next); }}>
      <SelectTrigger aria-label={label} size="sm" className="max-w-full">
        <SelectValue>{options.find(item => item.value === value)?.label || label}</SelectValue>
      </SelectTrigger>
      <SelectContent container={container}>
        {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
