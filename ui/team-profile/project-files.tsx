import { useMemo, useRef, useState } from 'react';
import { useTable, type ColumnDef } from '@tanstack/react-table';
import { FileIcon, LayoutGridIcon, ListIcon, MoreHorizontalIcon, UploadIcon } from 'lucide-react';
import { Badge } from './vendor/reui/badge';
import { Button } from './vendor/reui/button';
import { Card } from './vendor/reui/card';
import { DataGrid, dataGridFeatures } from './vendor/reui/data-grid/data-grid';
import { DataGridPagination } from './vendor/reui/data-grid/data-grid-pagination';
import { DataGridScrollArea } from './vendor/reui/data-grid/data-grid-scroll-area';
import { DataGridTable } from './vendor/reui/data-grid/data-grid-table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './vendor/reui/dropdown-menu';
import { Empty, EmptyHeader, EmptyTitle, EmptyMedia } from './vendor/reui/empty-nova';
import { FileType } from './vendor/reui/file-type';
import { Input } from './vendor/reui/input';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from './vendor/reui/item';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select';
import { Tabs, TabsList, TabsTrigger } from './vendor/reui/tabs';

type ProjectFile = {
  key: string; name: string; format: string; date: string; available: boolean;
  clientVisible: boolean; signed: boolean; canMove: boolean; canAnnotate: boolean;
};
type Filters = { query: string; format: string; view: 'grid' | 'list'; page: number };
type Action = 'open' | 'move' | 'remove' | 'annotate';
const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es');

export function ProjectFiles({ files, initialFilters, onFilters, onAction, onUpload, onLibrary, container }: {
  files: ProjectFile[]; initialFilters: Filters; onFilters: (value: Filters) => void;
  onAction: (action: Action, key: string) => void; onUpload: (files: FileList) => void;
  onLibrary?: () => void; container: HTMLElement;
}) {
  const [filters, setFilters] = useState(initialFilters);
  const chooser = useRef<HTMLInputElement>(null);
  const update = (patch: Partial<Filters>) => {
    const next = { ...filters, ...patch }; setFilters(next); onFilters(next);
  };
  const formats = [...new Set(files.map(file => file.format))].sort((a, b) => a.localeCompare(b, 'es'));
  const shown = useMemo(() => {
    const query = normalize(filters.query.trim());
    return files.filter(file => (!filters.format || file.format === filters.format) && normalize(file.name).includes(query));
  }, [files, filters.format, filters.query]);
  const status = (file: ProjectFile) => !file.available ? 'Solo nombre' : file.clientVisible ? 'Visible al cliente' : 'Oculto al cliente';
  const open = (file: ProjectFile) => <Button variant="link" className="h-auto whitespace-normal p-0 text-start" onClick={() => onAction('open', file.key)}>{file.name}</Button>;
  const actions = (file: ProjectFile) => <DropdownMenu>
    <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label={'Acciones de ' + file.name} />}><MoreHorizontalIcon aria-hidden="true" /></DropdownMenuTrigger>
    <DropdownMenuContent container={container} align="end">
      <DropdownMenuItem onClick={() => onAction('open', file.key)}>Abrir</DropdownMenuItem>
      {file.canAnnotate && <DropdownMenuItem onClick={() => onAction('annotate', file.key)}>Ver y anotar</DropdownMenuItem>}
      {file.canMove && <DropdownMenuItem onClick={() => onAction('move', file.key)}>Mover a Planos</DropdownMenuItem>}
      <DropdownMenuItem variant="destructive" onClick={() => onAction('remove', file.key)}>Eliminar archivo</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
  const columns = useMemo<ColumnDef<ProjectFile>[]>(() => [
    { accessorKey: 'name', header: 'Nombre', size: 245, cell: ({ row }) => <div className="flex min-w-0 items-center gap-2"><FileType aria-hidden="true" type={row.original.name} size="mini" variant="mono" />{open(row.original)}</div> },
    { accessorKey: 'format', header: 'Formato', size: 90 },
    { accessorKey: 'date', header: 'Fecha', size: 115, cell: ({ row }) => row.original.date || '—' },
    { id: 'visibility', header: 'Visibilidad', size: 160, cell: ({ row }) => <div className="flex flex-wrap gap-1"><Badge variant="outline">{status(row.original)}</Badge>{row.original.signed && <Badge variant="outline">Firmado</Badge>}</div> },
    { id: 'actions', header: () => <span className="sr-only">Acciones</span>, size: 48, cell: ({ row }) => actions(row.original) },
  ], [onAction, container]);
  const pageSize = 24;
  const pageCount = Math.max(1, Math.ceil(shown.length / pageSize));
  const pagination = { pageIndex: Math.min(filters.page, pageCount - 1), pageSize };
  const table = useTable({ features: dataGridFeatures, data: shown, columns, getRowId: file => file.key, pageCount,
    enableSorting: false, autoResetPageIndex: false, state: { pagination },
    onPaginationChange: change => update({ page: (typeof change === 'function' ? change(pagination) : change).pageIndex }),
  });
  return <section aria-label="Documentos del proyecto" className="flex min-w-0 flex-col gap-3" onDragOver={event => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  }} onDrop={event => {
    if (event.dataTransfer.files.length) { event.preventDefault(); onUpload(event.dataTransfer.files); }
  }}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-semibold">Documentos</h2>
      <div className="flex flex-wrap items-center gap-2">
        {onLibrary && <Button variant="outline" size="sm" onClick={onLibrary}>Ver biblioteca del proyecto</Button>}
        <Button size="sm" onClick={() => chooser.current?.click()}><UploadIcon aria-hidden="true" />Subir archivos</Button>
        <input ref={chooser} type="file" multiple hidden onChange={event => {
          if (event.target.files?.length) onUpload(event.target.files);
          event.target.value = '';
        }} />
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Input type="search" aria-label="Buscar archivos del proyecto" className="w-full sm:max-w-xs" placeholder="Buscar por nombre" value={filters.query} onChange={event => update({ query: event.target.value, page: 0 })} />
      <Select value={filters.format || 'all'} onValueChange={value => update({ format: value === 'all' ? '' : value || '', page: 0 })}>
        <SelectTrigger aria-label="Formato de archivo"><SelectValue>{filters.format || 'Todos los formatos'}</SelectValue></SelectTrigger>
        <SelectContent container={container}><SelectItem value="all">Todos los formatos</SelectItem>{formats.map(format => <SelectItem key={format} value={format}>{format}</SelectItem>)}</SelectContent>
      </Select>
      <Tabs value={filters.view} onValueChange={view => { if (view === 'grid' || view === 'list') update({ view, page: 0 }); }}>
        <TabsList aria-label="Vista de documentos"><TabsTrigger value="grid"><LayoutGridIcon aria-hidden="true" />Cuadrícula</TabsTrigger><TabsTrigger value="list"><ListIcon aria-hidden="true" />Lista</TabsTrigger></TabsList>
      </Tabs>
    </div>
    {shown.length ? <DataGrid table={table} recordCount={shown.length} tableLayout={{ dense: true, width: 'fixed' }} i18n={{
      labels: { previousPage: 'Página anterior', nextPage: 'Página siguiente', goToPage: page => 'Ir a la página ' + page, paginationInfo: ({ from, to, count }) => from + '–' + to + ' de ' + count + ' documentos' },
    }}>
      {filters.view === 'list' ? <Card className="min-w-0 py-0"><DataGridScrollArea orientation="horizontal"><DataGridTable /></DataGridScrollArea></Card>
        : <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 2xl:grid-cols-3">
          {table.getRowModel().rows.map(({ original: file }) => <Item key={file.key} variant="outline" className="min-w-0">
            <ItemMedia><FileType aria-hidden="true" type={file.name} size="sm" variant="mono" /></ItemMedia>
            <ItemContent className="min-w-0"><ItemTitle>{open(file)}</ItemTitle>
              <ItemDescription>{[file.format, file.date, status(file), file.signed && 'Firmado'].filter(Boolean).join(' · ')}</ItemDescription>
            </ItemContent><ItemActions>{actions(file)}</ItemActions>
          </Item>)}
        </div>}
      {pageCount > 1 && <DataGridPagination sizes={[]} />}
    </DataGrid> : <Empty className="border"><EmptyHeader><EmptyMedia variant="icon"><FileIcon aria-hidden="true" /></EmptyMedia>
      <EmptyTitle>{files.length ? 'No hay archivos que coincidan' : 'Todavía no hay archivos'}</EmptyTitle></EmptyHeader></Empty>}
  </section>;
}
