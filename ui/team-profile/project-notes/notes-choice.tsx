import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '../vendor/reui/select';

export function Choice({value,options,label,change}:{value:string;options:{value:string;label:string}[];label:string;change:(value:string)=>void}){
 return <Select value={value} items={options} onValueChange={next=>{if(next!=null)change(String(next));}}>
  <SelectTrigger aria-label={label} className="w-full"><SelectValue/></SelectTrigger>
  <SelectContent>{options.map(option=><SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
 </Select>;
}
