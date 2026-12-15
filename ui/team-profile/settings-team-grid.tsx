import { useMemo, useState, type FormEvent } from 'react'
import { useTable, type ColumnDef, type PaginationState, type SortingState } from '@tanstack/react-table'
import { CircleAlertIcon, FilterIcon, MailXIcon, MoreHorizontalIcon, PencilIcon, PlusIcon, SearchIcon, ShieldCheckIcon, Trash2Icon, UserPlusIcon, UserRoundXIcon, XIcon } from 'lucide-react'
import { accountTeamLayouts } from './licensed/account-team-layouts'
import { SettingRow } from './licensed/account-team-setting-row'
import { RelaySheet, RelaySheetRow } from './licensed/relay-sheet'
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './vendor/reui/dropdown-menu'
import { FieldGroup } from './vendor/reui/field'
import { Frame, FrameDescription, FrameFooter, FrameHeader, FramePanel, FrameTitle } from './vendor/reui/frame'
import { Input } from './vendor/reui/input'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from './vendor/reui/input-group'
import { Label } from './vendor/reui/label'
import { Popover, PopoverContent, PopoverTrigger } from './vendor/reui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select'
import { Separator } from './vendor/reui/separator'

type Member = { id: string; name: string; email: string; role: string; roleId: string; protected: boolean }
type Invitation = { id: string; email: string; role: string }
type Role = { id: string; name: string; description: string; profile: string; revision: number }
type Profile = { id: string; name: string; description: string }
type TeamForm = { mode: 'invite' } | { mode: 'role'; role?: Role } | { mode: 'assignment'; member: Member }

export type TeamSnapshot = {
  loaded: boolean
  loading: boolean
  busy: boolean
  error: string
  scope: string
  members: Member[]
  invitations: Invitation[]
  roles: Role[]
  profiles: Profile[]
  defaultRole: string
}

export type TeamActions = {
  reload: () => void
  invite: (email: string, role: string) => boolean | Promise<boolean>
  saveRole: (id: string | null, revision: number | null, name: string, profile: string) => boolean | Promise<boolean>
  removeRole: (id: string) => void
  saveAssignment: (memberId: string, roleId: string) => boolean | Promise<boolean>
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

function TeamRowActions({ row, actions, busy, container, assign }: {
  row: TeamRow; actions: TeamActions; busy: boolean; container?: HTMLElement; assign: (member: Member) => void
}) {
  if (row.protected) return null
  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button type="button" size="icon-sm" variant="ghost" className={cells.actionIcon}
      aria-label={'Acciones de ' + row.name} disabled={busy} />}><MoreHorizontalIcon aria-hidden="true" /></DropdownMenuTrigger>
    <DropdownMenuContent side="bottom" align="end" className={cells.actionMenu} container={container}>
      {row.status === 'Invitación pendiente' ?
        <DropdownMenuItem variant="destructive" onClick={() => actions.cancelInvite(row.id)}><MailXIcon aria-hidden="true" /> Cancelar invitación</DropdownMenuItem> :
        <>
          <DropdownMenuItem onClick={() => assign(row)}><ShieldCheckIcon aria-hidden="true" /> Cambiar rol</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => actions.remove(row.id)}><UserRoundXIcon aria-hidden="true" /> Retirar acceso</DropdownMenuItem>
        </>}
    </DropdownMenuContent>
  </DropdownMenu>
}

function TeamEditor({ editor, team, actions, container, close }: {
  editor: TeamForm; team: TeamSnapshot; actions: TeamActions; container?: HTMLElement; close: () => void
}) {
  const { mode } = editor
  const role = editor.mode === 'role' ? editor.role : undefined
  const member = editor.mode === 'assignment' ? editor.member : undefined
  const [text, setText] = useState(role?.name ?? '')
  const [selection, setSelection] = useState(() => {
    if (mode === 'role') return role?.profile ?? team.profiles[0]?.id ?? ''
    if (mode === 'invite') return team.defaultRole
    return member?.roleId || team.roles[0]?.id || ''
  })
  const [submitted, setSubmitted] = useState(false)
  const options = mode === 'role' ? team.profiles.map(profile => ({ id: profile.id, name: profile.name + ' — ' + profile.description })) :
    mode === 'invite' ? [...team.roles, { id: 'admin', name: 'Administrador' }] : team.roles
  const title = mode === 'invite' ? 'Invitar al equipo' : mode === 'assignment' ? 'Cambiar rol' : role ? 'Editar rol' : 'Crear rol'
  const description = mode === 'invite' ? 'El correo se envía al pulsar Invitar.' :
    member ? member.name + ' · ' + member.email : 'Los cambios de permisos se aplican a todas las personas que tengan este rol.'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    const saved = mode === 'invite' ? await actions.invite(text, selection) :
      member ? await actions.saveAssignment(member.id, selection) :
        await actions.saveRole(role?.id ?? null, role?.revision ?? null, text, selection)
    if (saved) close()
  }
  return <RelaySheet title={title} description={description} formId="team-settings-editor"
    container={container} onClose={close} onSubmit={submit} busy={team.busy}
    disabled={(mode !== 'assignment' && !text.trim()) || !options.some(option => option.id === selection)}
    submitLabel={mode === 'invite' ? 'Invitar' : 'Guardar cambios'} fullScreenMobile>
    <FieldGroup>
      {mode !== 'assignment' && <RelaySheetRow title={mode === 'invite' ? 'Correo electrónico' : 'Nombre del rol'} htmlFor="team-editor-text">
        <Input id="team-editor-text" type={mode === 'invite' ? 'email' : 'text'} autoComplete="off"
          maxLength={mode === 'role' ? 80 : undefined} required disabled={team.busy}
          value={text} onChange={event => setText(event.currentTarget.value)} />
      </RelaySheetRow>}
      <RelaySheetRow title={mode === 'role' ? 'Permisos' : 'Rol'} htmlFor="team-editor-selection">
        <Select value={selection} items={options.map(item => ({value: item.id, label: item.name}))}
          disabled={team.busy} onValueChange={next => { if (next) setSelection(next) }}>
          <SelectTrigger id="team-editor-selection" className="w-full min-w-0 [&_[data-slot=select-value]]:truncate"><SelectValue /></SelectTrigger>
          <SelectContent container={container}>
            {options.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </RelaySheetRow>
      {submitted && team.error && <Alert variant="destructive" role="alert">
        <CircleAlertIcon aria-hidden="true" /><AlertDescription>{team.error}</AlertDescription>
      </Alert>}
    </FieldGroup>
  </RelaySheet>
}

function TeamRoles({ roles, busy, actions, edit }: { roles: Role[]; busy: boolean; actions: TeamActions; edit: (role?: Role) => void }) {
  return <Frame spacing="sm">
    <FrameHeader className={layout.header}>
      <div className={layout.headerText}>
        <FrameTitle role="heading" aria-level={2}>Roles y permisos</FrameTitle>
        <FrameDescription>Crea roles con los perfiles de acceso disponibles.</FrameDescription>
      </div>
      <Button type="button" variant="outline" disabled={busy} onClick={() => edit()}><PlusIcon aria-hidden="true" /> Crear rol</Button>
    </FrameHeader>
    <FramePanel className={workspace.panel}>
      <FieldGroup className={workspace.fields}>
        {roles.map((role, index) => <SettingRow key={role.id} title={role.name} description={role.description} last={index === roles.length - 1}>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => edit(role)} aria-label={'Editar rol ' + role.name}>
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
  const [editor, setEditor] = useState<(TeamForm & { scope: string }) | null>(null)
  const editing = editor && editor.scope === team.scope ? editor : null
  const openEditor = (form: TeamForm) => setEditor({ ...form, scope: team.scope })
  const rows = useMemo<TeamRow[]>(() => [
    ...team.members.map(member => ({ ...member, status: 'Activo' as const })),
    ...team.invitations.map(invite => ({ ...invite, name: invite.email, roleId: '', protected: false, status: 'Invitación pendiente' as const })),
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
      cell: ({ row }) => <TeamRowActions row={row.original} actions={actions} busy={team.busy} container={container}
        assign={member => setEditor({mode: 'assignment', member, scope: team.scope})} /> },
  ], [actions, team.busy, team.scope, container])
  const pageCount = Math.ceil(filtered.length / pagination.pageSize)
  const table = useTable({ features: dataGridFeatures, columns, data: filtered, pageCount,
    getRowId: row => row.status + ':' + row.id,
    state: { pagination: {...pagination, pageIndex: Math.min(pagination.pageIndex, Math.max(0, pageCount - 1)) }, sorting },
    onPaginationChange: setPagination, onSortingChange: setSorting })

  return <div className={workspace.wrapper} data-account-view="equipo">
    {team.error && !editing && <Alert variant="destructive" role="alert">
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
          <Button type="button" disabled={!team.loaded || team.busy} onClick={() => openEditor({mode: 'invite'})}>
            <UserPlusIcon aria-hidden="true" /> Invitar al equipo
          </Button>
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
    {team.loaded && <TeamRoles roles={team.roles} busy={team.busy} actions={actions} edit={role => openEditor({mode: 'role', role})} />}
    {editing && <TeamEditor editor={editing} team={team} actions={actions} container={container} close={() => setEditor(null)} />}
  </div>
}
