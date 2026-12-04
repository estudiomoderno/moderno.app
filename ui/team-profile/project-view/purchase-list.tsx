import { ArrowUpRightIcon, MapPinIcon, PackageIcon, SearchIcon } from 'lucide-react'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '../vendor/reui/item'
import { Badge } from '../vendor/reui/badge'
import { Button } from '../vendor/reui/button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '../vendor/reui/input-group'
import { Choice, choices, IconButton } from './controls'
import { purchaseStatuses, references, type Purchase } from './model'

export const initialPurchaseFilters = { search: '', location: '', status: '' }

export function PurchaseList({ purchases, selected, filters, onFilters, onSelect, onOpen, onLocate, onFull }: {
  purchases: Purchase[]; selected?: string
  filters: typeof initialPurchaseFilters; onFilters: (value: typeof initialPurchaseFilters) => void
  onSelect: (item: Purchase) => void; onOpen: (item: Purchase) => void; onLocate: (item: Purchase) => void; onFull: () => void
}) {
  const { search, location, status } = filters
  const visible = purchases.filter(item => {
    const term = search.trim().toLocaleLowerCase('es')
    return (item.name + ' ' + item.room).toLocaleLowerCase('es').includes(term)
      && (!location || location === (references(item).length ? 'Ubicados' : 'Sin ubicar'))
      && (!status || item.status === status)
  })
  return <div className="grid gap-3 p-2">
    <Button size="sm" className="justify-self-start" onClick={onFull}>Abrir lista completa <ArrowUpRightIcon /></Button>
    <InputGroup className="w-full">
      <InputGroupAddon><SearchIcon /></InputGroupAddon>
      <InputGroupInput placeholder="Buscar compras…" aria-label="Buscar compras" value={search} onChange={event => onFilters({ ...filters, search: event.currentTarget.value })} />
    </InputGroup>
    <div className="flex flex-wrap gap-2">
      <Choice label="Filtrar por ubicación" value={location} options={[{ value: '', label: 'Todas las ubicaciones' }, ...choices(['Ubicados', 'Sin ubicar'])]} onChange={value => onFilters({ ...filters, location: value })} />
      <Choice label="Filtrar por estado" value={status} options={[{ value: '', label: 'Todos los estados' }, ...choices(purchaseStatuses)]} onChange={value => onFilters({ ...filters, status: value })} />
    </div>
    <ItemGroup className="gap-1.5">
      {visible.map(item => {
        const count = references(item).length
        const src = item.item?.img
        const localImage = typeof src === 'string' && (/^data:image\/(png|jpeg|webp);base64,/i.test(src) || /^\/brand\//.test(src))
        return <Item key={item.id} variant={selected === item.id ? 'muted' : 'outline'} size="sm" data-selected={selected === item.id}>
          <ItemMedia variant={localImage ? 'image' : 'icon'}>
            {localImage ? <img src={src} alt="" /> : <PackageIcon />}
          </ItemMedia>
          <ItemContent>
            <ItemTitle><Button type="button" variant="ghost" size="sm" className="h-auto min-w-0 justify-start px-0 text-left whitespace-normal wrap-break-word" aria-pressed={selected === item.id} onClick={() => onSelect(item)}>{item.name}</Button></ItemTitle>
            <ItemDescription>{item.room} · {item.quantity} {item.unit}</ItemDescription>
            <div className="flex flex-wrap gap-1">
              <Badge variant="outline">{item.status}</Badge>
              <span className="text-muted-foreground text-xs">{count ? count + (count === 1 ? ' referencia' : ' referencias') : 'Sin ubicar'}</span>
            </div>
          </ItemContent>
          <ItemActions>
            <IconButton label={'Abrir ficha de ' + item.name} onClick={() => onOpen(item)}><ArrowUpRightIcon /></IconButton>
            {count > 0 && <IconButton label={'Ver en plano · ' + item.name} onClick={() => onLocate(item)}><MapPinIcon /></IconButton>}
          </ItemActions>
        </Item>
      })}
    </ItemGroup>
    {!visible.length && <p className="text-muted-foreground text-sm">No hay compras que coincidan.</p>}
  </div>
}
