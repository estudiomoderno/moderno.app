import { useMemo, useState, type FormEvent } from 'react'
import { useTable, type ColumnDef, type PaginationState, type SortingState } from '@tanstack/react-table'
import { CircleAlertIcon, FilterIcon, MailXIcon, MoreHorizontalIcon, PencilIcon, PlusIcon, SearchIcon, ShieldCheckIcon, Trash2Icon, UserPlusIcon, UserRoundXIcon, XIcon } from 'lucide-react'
import { accountTeamLayouts } from './licensed/account-team-layouts'
import { SettingRow } from './licensed/account-team-setting-row'
import { Alert, AlertDescription } from './vendor/reui/alert'
import { Avatar, AvatarFallback } from './vendor/reui/avatar'
import { Badge } from './vendor/reui/badge'
import { Button } from './vendor/reui/button'
import { Checkbox } from './vendor/reui/checkbox'
import { DataGrid, dataGridFeatures, type DataGridFeatures } from './vendor/reui/data-grid/data-grid'
import { DataGridColumnHeader } from './vendor/reui/data-grid/data-grid-column-header'
import { DataGridPagination } from './vendor/reui/data-grid/data-grid-pagination'
import { DataGridScrollArea } from './vendor/reui/data-grid/data-grid-scroll-area'
import { DataGridTable } from './vendor/reui/data-grid/data-grid-table'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from './vendor/reui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './vendor/reui/dropdown-menu'
import { Field, FieldGroup, FieldLabel } from './vendor/reui/field'
import { Frame, FrameDescription, FrameFooter, FrameHeader, FramePanel, FrameTitle } from './vendor/reui/frame'
import { Input } from './vendor/reui/input'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from './vendor/reui/input-group'
import { Label } from './vendor/reui/label'
import { Popover, PopoverContent, PopoverTrigger } from './vendor/reui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select'
import { Separator } from './vendor/reui/separator'

type Member = { id: string; name: string; email: string; role: string; protected: boolean }
type Invitation = { id: string; email: string; role: string }
type Role = { id: string; name: string; description: string }

export type TeamSnapshot = {
  loaded: boolean
  loading: boolean
  busy: boolean
  error: string
  members: Member[]
  invitations: Invitation[]
  roles: Role[]
  defaultRole: string
}

export type TeamActions = {
  reload: () => void
  invite: (email: string, role: string) => boolean | Promise<boolean>
  editRole: (id: string | null) => void
  removeRole: (id: string) => void
  assign: (id: string) => void
  remove: (id: string) => void
  cancelInvite: (id: string) => void
}

const { team: layout, teamColumns: cells, workspace } = accountTeamLayouts
const statuses = ['Activo', 'Invitación pendiente'] as const
type Status = typeof statuses[number]
type TeamRow = Member & { status: Status }

function TeamStatus({ status }: { status: Status }) {
  return <Badge variant={status === 'Activo' ? 'success-light' : 'info-light'}>{status}</Badge>
}

function TeamPerson({ row }: { row: TeamRow }) {
  const initials = row.name.split(/[\s@._-]+/).slice(0, 2).map(part => part.charAt(0)).join('').toLocaleUpperCase('es')
  return <div className={cells.identity}>
    <div className={cells.avatarBox}>
      <Avatar className={cells.avatar}><AvatarFallback>{initials}</AvatarFallback></Avatar>
    </div>
    <div className={cells.nameGroup}>
      <div className={cells.nameRow}>
        <span className={cells.name} title={row.name}>{row.name}</span>
        {row.protected && <Badge variant="info-light" size="sm">Administrador</Badge>}
      </div>
      {row.email !== row.name && <div className={cells.email} title={row.email}>{row.email}</div>}
    </div>
  </div>
}

function TeamRowActions({ row, actions, busy, container }: {
  row: TeamRow; actions: TeamActions; busy: boolean; container?: HTMLElement
}) {
  if (row.protected) return null
  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button type="button" size="icon-sm" variant="ghost" className={cells.actionIcon}
      aria-label={'Acciones de ' + row.name} disabled={busy} />}><MoreHorizontalIcon aria-hidden="true" /></DropdownMenuTrigger>
    <DropdownMenuContent side="bottom" align="end" className={cells.actionMenu} container={container}>
      {row.status === 'Invitación pendiente' ?
        <DropdownMenuItem variant="destructive" onClick={() => actions.cancelInvite(row.id)}><MailXIcon aria-hidden="true" /> Cancelar invitación</DropdownMenuItem> :
        <>
          <DropdownMenuItem onClick={() => actions.assign(row.id)}><ShieldCheckIcon aria-hidden="true" /> Cambiar rol</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => actions.remove(row.id)}><UserRoundXIcon aria-hidden="true" /> Retirar acceso</DropdownMenuItem>
        </>}
    </DropdownMenuContent>
  </DropdownMenu>
}

function InviteTeam({ team, actions, container }: { team: TeamSnapshot; actions: TeamActions; container?: HTMLElement }) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState(team.defaultRole)
  const [submitted, setSubmitted] = useState(false)
  const roles = [...team.roles, { id: 'admin', name: 'Administrador' }]
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    if (await actions.invite(email, role)) setOpen(false)
  }
  return <Dialog open={open} onOpenChange={next => {
    if (!next && team.busy) return
    if (next) { setEmail(''); setRole(team.defaultRole); setSubmitted(false) }
    setOpen(next)
  }}>
    <DialogTrigger render={<Button type="button" disabled={!team.loaded || team.busy} />}>
      <UserPlusIcon aria-hidden="true" /> Invitar al equipo
    </DialogTrigger>
    <DialogContent container={container} showCloseButton={!team.busy}>
      <DialogHeader>
        <DialogTitle>Invitar al equipo</DialogTitle>
        <DialogDescription>El correo se envía al pulsar Invitar.</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={submit}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="team-email">Correo electrónico</FieldLabel>
            <Input id="team-email" type="email" autoComplete="off" required disabled={team.busy}
              value={email} onChange={event => setEmail(event.currentTarget.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="team-role">Rol</FieldLabel>
            <Select value={role} items={roles.map(item => ({ value: item.id, label: item.name }))}
              disabled={team.busy} onValueChange={next => { if (next) setRole(next) }}>
              <SelectTrigger id="team-role" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent container={container}>
                {roles.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        </FieldGroup>
        {submitted && team.error && <Alert variant="destructive" role="alert">
          <CircleAlertIcon aria-hidden="true" /><AlertDescription>{team.error}</AlertDescription>
        </Alert>}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={team.busy} />}>Cancelar</DialogClose>
          <Button type="submit" disabled={team.busy}>Invitar</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}

function TeamRoles({ roles, busy, actions }: { roles: Role[]; busy: boolean; actions: TeamActions }) {
  return <Frame spacing="sm">
    <FrameHeader className={layout.header}>
      <div className={layout.headerText}>
        <FrameTitle role="heading" aria-level={2}>Roles y permisos</FrameTitle>
        <FrameDescription>Crea roles con los perfiles de acceso disponibles.</FrameDescription>
      </div>
      <Button type="button" variant="outline" disabled={busy} onClick={() => actions.editRole(null)}><PlusIcon aria-hidden="true" /> Crear rol</Button>
    </FrameHeader>
    <FramePanel className={workspace.panel}>
      <FieldGroup className={workspace.fields}>
        {roles.map((role, index) => <SettingRow key={role.id} title={role.name} description={role.description} last={index === roles.length - 1}>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => actions.editRole(role.id)} aria-label={'Editar rol ' + role.name}>
              <PencilIcon aria-hidden="true" /> Editar
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => actions.removeRole(role.id)} aria-label={'Eliminar rol ' + role.name}>
              <Trash2Icon aria-hidden="true" /> Eliminar
            </Button>
          </div>
        </SettingRow>)}
        {!roles.length && <SettingRow title="No hay roles personalizados" last><span /></SettingRow>}
      </FieldGroup>
    </FramePanel>
  </Frame>
}

export function SettingsTeamGrid({ team, actions, container }: { team: TeamSnapshot; actions: TeamActions; container?: HTMLElement }) {
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 5 })
  const [sorting, setSorting] = useState<SortingState>([{ id: 'name', desc: false }])
  const [search, setSearch] = useState('')
  const [selectedStatuses, setStatuses] = useState<Status[]>([])
  const rows = useMemo<TeamRow[]>(() => [
    ...team.members.map(member => ({ ...member, status: 'Activo' as const })),
    ...team.invitations.map(invite => ({ ...invite, name: invite.email, protected: false, status: 'Invitación pendiente' as const })),
  ], [team.members, team.invitations])
  const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es')
  const query = normalize(search.trim())
  const filtered = useMemo(() => rows.filter(row => (!selectedStatuses.length || selectedStatuses.includes(row.status)) &&
    [row.name, row.email, row.role].some(field => normalize(field).includes(query))), [rows, selectedStatuses, query])
  const count = (status: Status) => rows.filter(row => row.status === status).length
  const activeFilters = Boolean(search.trim() || selectedStatuses.length)
  const firstPage = () => setPagination(current => ({ ...current, pageIndex: 0 }))
  const clearFilters = () => { setSearch(''); setStatuses([]); firstPage() }
  const columns = useMemo<ColumnDef<DataGridFeatures, TeamRow>[]>(() => [
    { id: 'name', accessorKey: 'name', size: 300, enableHiding: false,
      header: ({ column }) => <DataGridColumnHeader column={column} />, meta: { headerTitle: 'Persona' },
      cell: ({ row }) => <TeamPerson row={row.original} /> },
    { id: 'role', accessorKey: 'role', size: 180,
      header: ({ column }) => <DataGridColumnHeader column={column} />, meta: { headerTitle: 'Rol' },
      cell: ({ row }) => <span className={cells.role}>{row.original.role}</span> },
    { id: 'status', accessorKey: 'status', size: 130,
      header: ({ column }) => <DataGridColumnHeader column={column} />, meta: { headerTitle: 'Estado' },
      cell: ({ row }) => <TeamStatus status={row.original.status} /> },
    { id: 'actions', size: 50, enableSorting: false,
      cell: ({ row }) => <TeamRowActions row={row.original} actions={actions} busy={team.busy} container={container} /> },
  ], [actions, team.busy, container])
  const pageCount = Math.ceil(filtered.length / pagination.pageSize)
  const table = useTable({ features: dataGridFeatures, columns, data: filtered, pageCount,
    getRowId: row => row.status + ':' + row.id,
    state: { pagination: {...pagination, pageIndex: Math.min(pagination.pageIndex, Math.max(0, pageCount - 1)) }, sorting },
    onPaginationChange: setPagination, onSortingChange: setSorting })

  return <div className={workspace.wrapper} data-account-view="equipo">
    {team.error && <Alert variant="destructive" role="alert">
      <CircleAlertIcon aria-hidden="true" /><AlertDescription>{team.error}</AlertDescription>
      <Button type="button" variant="outline" size="sm" disabled={team.busy || team.loading} onClick={actions.reload}>Volver a cargar</Button>
    </Alert>}
    <DataGrid table={table} recordCount={filtered.length} isLoading={team.loading && !team.loaded}
      emptyMessage={activeFilters ? 'No hay personas que coincidan con los filtros.' : 'No hay personas ni invitaciones pendientes.'}
      tableLayout={{ columnsPinnable: false, columnsResizable: false, columnsMovable: false, columnsVisibility: false, headerSticky: false, dense: true }}
      i18n={{ labels: {
        sortAscending: 'Ascendente', sortDescending: 'Descendente', loading: 'Cargando personas y permisos…',
        rowsPerPage: 'Personas por página', previousPage: 'Página anterior', nextPage: 'Página siguiente',
        goToPage: page => `Ir a la página ${page}`, paginationInfo: ({from, to, count}) => `${from}–${to} de ${count}`,
      } }}>
      <Frame variant="default" spacing="sm" className={layout.frame}>
        <FrameHeader className={layout.header}>
          <div className={layout.headerText}>
            <FrameTitle id="team-heading" className={layout.title} role="heading" aria-level={2}>Personas</FrameTitle>
            <FrameDescription className={layout.description}>Gestiona quién tiene acceso al estudio.</FrameDescription>
          </div>
          <InviteTeam team={team} actions={actions} container={container} />
        </FrameHeader>
        <FramePanel className={layout.panel}>
          <div className={layout.toolbarWrapper}>
            <div className={layout.toolbar}>
              <InputGroup className={layout.inputGroup}>
                <InputGroupAddon align="inline-start"><SearchIcon aria-hidden="true" /></InputGroupAddon>
                <InputGroupInput type="search" aria-label="Buscar en el equipo" placeholder="Buscar en el equipo" autoComplete="off" value={search}
                  onChange={event => { setSearch(event.currentTarget.value); firstPage() }} />
                {search && <InputGroupAddon align="inline-end">
                  <InputGroupButton type="button" aria-label="Limpiar búsqueda" size="icon-xs" onClick={() => { setSearch(''); firstPage() }}><XIcon aria-hidden="true" /></InputGroupButton>
                </InputGroupAddon>}
              </InputGroup>
              <Popover>
                <PopoverTrigger render={<Button type="button" variant="outline" aria-label="Filtrar por estado" />}>
                  <FilterIcon aria-hidden="true" /> Estado
                  {selectedStatuses.length > 0 && <Badge size="sm" variant="info-light">{selectedStatuses.length}</Badge>}
                </PopoverTrigger>
                <PopoverContent align="start" className={layout.filterPopover} container={container}>
                  <span className={layout.filterLabel}>Filtrar por estado</span>
                  {statuses.map((status, index) => <div key={status} className={layout.filterRow}>
                    <Checkbox id={'team-status-' + index} checked={selectedStatuses.includes(status)} onCheckedChange={checked => {
                      setStatuses(current => checked ? [...current, status] : current.filter(item => item !== status)); firstPage()
                    }} />
                    <Label htmlFor={'team-status-' + index} className={layout.filterOption}>
                      <TeamStatus status={status} /><span className={layout.filterCount}>{count(status)}</span>
                    </Label>
                  </div>)}
                </PopoverContent>
              </Popover>
              {activeFilters && <Button type="button" variant="ghost" size="sm" className={layout.clear} onClick={clearFilters}>Limpiar filtros</Button>}
            </div>
          </div>
          <Separator />
          <DataGridScrollArea><DataGridTable /></DataGridScrollArea>
        </FramePanel>
        <FrameFooter><DataGridPagination /></FrameFooter>
      </Frame>
    </DataGrid>
    {team.loaded && <TeamRoles roles={team.roles} busy={team.busy} actions={actions} />}
  </div>
}
