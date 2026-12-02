import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Label, Pie, PieChart, XAxis, YAxis } from 'recharts';
import { Button } from '../vendor/reui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../vendor/reui/card';
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from './chart';

export type Month = { key: string; tick: string; label: string; income: number; expense: number; incomeTotal: number; expenseTotal: number };
type Project = { id: string; code: string; name: string; amount: number };
type Collection = { cutoff: string; count: number; excluded: number; paid: number; pending: number };
export type Summary = {
  months: Month[];
  collections: Collection;
  projects: Project[];
  range: { from: string; to: string; label: string };
};
export type Destination = 'facturas' | 'contabilidad' | 'proyecto';
export type ChartProps = Summary & {
  locale: string;
  format: (value: number) => string;
  animate: boolean;
  canOpen: (view: Destination) => boolean;
  onOpen: (view: Destination, projectId?: string) => void;
};

const flows = {
  income: { label: 'Ingresos registrados', color: 'var(--finance-income)' },
  expense: { label: 'Gastos registrados', color: 'var(--finance-expense)' },
} satisfies ChartConfig;
const trends = {
  incomeTotal: { label: 'Ingresos acumulados', color: 'var(--finance-income)' },
  expenseTotal: { label: 'Gastos acumulados', color: 'var(--finance-expense)' },
} satisfies ChartConfig;
const receivables = {
  paid: { label: 'Cobrados', color: 'var(--finance-paid)' },
  pending: { label: 'Pendientes', color: 'var(--finance-pending)' },
} satisfies ChartConfig;
const billed = { amount: { label: 'Facturado sin IVA', color: 'var(--finance-income)' } } satisfies ChartConfig;
const monthsPerPage = 12;

function Panel({ title, description, empty, children }: { title: string; description: string; empty?: string; children: ReactNode }) {
  const id = useId();
  return <section aria-labelledby={id} className="min-w-0">
    <Card className="h-full gap-3">
      <CardHeader>
        <CardTitle id={id} role="heading" aria-level={2}>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="min-w-0">
        {empty ? <p className="text-muted-foreground grid min-h-56 place-items-center text-center text-sm" role="status">{empty}</p> : children}
      </CardContent>
    </Card>
  </section>;
}

function AmountTooltip({ config, format, title, nameKey, indicator = 'dot', ...tooltipProps }: {
  config: ChartConfig; format: ChartProps['format']; title: (label: unknown) => ReactNode; nameKey?: string; indicator?: 'dot' | 'dashed';
} & Omit<ComponentProps<typeof ChartTooltipContent>, 'title'>) {
  return <ChartTooltipContent {...tooltipProps} nameKey={nameKey} className="max-w-[min(100%,17rem)] min-w-36 gap-2 wrap-anywhere" indicator={indicator}
    labelFormatter={value => title(value)}
    formatter={(value, name) => {
      const series = config[String(name)];
      return <div className="flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-muted-foreground flex items-center gap-1.5">
          <span className="inline-block size-2.5 shrink-0 rounded-xs" style={{ backgroundColor: series?.color }} aria-hidden="true" />
          {series?.label ?? name}
        </span>
        <span className="text-foreground ms-auto font-semibold tabular-nums">{format(Number(value))}</span>
      </div>;
    }} />;
}

function LedgerLinks({ canOpen, onOpen }: Pick<ChartProps, 'canOpen' | 'onOpen'>) {
  return <div className="mt-2 flex flex-wrap gap-1">
    {canOpen('facturas') && <Button type="button" variant="ghost" size="sm" onClick={() => onOpen('facturas')}>Ver ventas</Button>}
    {canOpen('contabilidad') && <Button type="button" variant="ghost" size="sm" onClick={() => onOpen('contabilidad')}>Ver gastos</Button>}
  </div>;
}

/* Grouped bars: @reui/c-chart-2. Glowing dot areas: @reui/c-chart-16. */
function MovementChart({ rows, total, format, locale, animate, canOpen, onOpen }: Pick<ChartProps, 'format' | 'locale' | 'animate' | 'canOpen' | 'onOpen'> & {
  rows: Month[]; total?: boolean;
}) {
  const gradient = useId().replace(/:/g, '');
  const config = total ? trends : flows;
  const tickLabel = (key: string) => rows.find(row => row.key === key)?.tick ?? key;
  const rangeLabel = (key: unknown) => rows.find(row => row.key === key)?.label ?? String(key);
  const ticks = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  const x = <XAxis dataKey="key" tickFormatter={tickLabel} tickLine={false} axisLine={false} tickMargin={8} minTickGap={14} />;
  const y = <YAxis width={47} tickFormatter={value => ticks.format(value)} tickLine={false} axisLine={false} tickMargin={6} tickCount={5} />;
  const tooltip = <ChartTooltip cursor={total ? true : { fill: 'var(--muted)' }}
    content={<AmountTooltip config={config} format={format} title={rangeLabel} indicator={total ? 'dashed' : 'dot'} />} />;
  const legend = <ChartLegend content={<ChartLegendContent className="flex-wrap gap-x-3 gap-y-1" />} />;
  const sales = canOpen('facturas') ? () => onOpen('facturas') : undefined;
  const spend = canOpen('contabilidad') ? () => onOpen('contabilidad') : undefined;
  const margin = { top: 10, right: 12, bottom: 4, left: 0 };
  return <Panel title={total ? 'Evolución económica' : 'Ingresos frente a gastos'}
    description={total ? 'Ingresos y gastos acumulados desde el inicio del periodo.' : 'Movimientos registrados agrupados por mes.'}
    empty={!rows.length ? 'Sin movimientos con fecha en el periodo.' : undefined}>
    <ChartContainer config={config} className="finance-chart-surface h-64 w-full">
      {total ? <AreaChart accessibilityLayer data={rows} margin={margin}>
        <defs>
          {(['income', 'expense'] as const).map(key => <linearGradient key={key} id={gradient + key} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={`var(--finance-${key})`} stopOpacity={0.38} />
            <stop offset="100%" stopColor={`var(--finance-${key})`} stopOpacity={0.06} />
          </linearGradient>)}
        </defs>
        <CartesianGrid vertical={false} />{x}{y}{tooltip}{legend}
        <Area dataKey="incomeTotal" type="linear" stroke="var(--finance-income-edge)" strokeWidth={2}
          fill={`url(#${gradient}income)`} activeDot={{ r: 5, fill: 'var(--finance-income-edge)', onClick: sales, cursor: sales ? 'pointer' : undefined }} isAnimationActive={animate} animationDuration={400} />
        <Area dataKey="expenseTotal" type="linear" stroke="var(--finance-expense-edge)" strokeWidth={2} strokeDasharray="5 3"
          fill={`url(#${gradient}expense)`} activeDot={{ r: 5, fill: 'var(--finance-expense-edge)', onClick: spend, cursor: spend ? 'pointer' : undefined }} isAnimationActive={animate} animationDuration={400} />
      </AreaChart> : <BarChart accessibilityLayer data={rows} margin={margin} barGap={4}>
        <CartesianGrid vertical={false} />{x}{y}{tooltip}{legend}
        <Bar dataKey="income" fill="var(--color-income)" stroke="var(--finance-income-edge)" strokeWidth={1} radius={4}
          maxBarSize={24} cursor={sales ? 'pointer' : undefined} onClick={sales} isAnimationActive={animate} animationDuration={400} />
        <Bar dataKey="expense" fill="var(--color-expense)" stroke="var(--finance-expense-edge)" strokeWidth={1} radius={4}
          maxBarSize={24} cursor={spend ? 'pointer' : undefined} onClick={spend} isAnimationActive={animate} animationDuration={400} />
      </BarChart>}
    </ChartContainer>
    {!total && <LedgerLinks canOpen={canOpen} onOpen={onOpen} />}
  </Panel>;
}

/* Donut center total and labeled segments: @reui/c-chart-19 and @reui/c-chart-22. */
function CollectionsChart({ collections, locale, format, animate, canOpen, onOpen }: Pick<ChartProps, 'collections' | 'locale' | 'format' | 'animate' | 'canOpen' | 'onOpen'>) {
  const { paid, pending, cutoff, count, excluded } = collections;
  const total = paid + pending;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(cutoff));
  const series = [{ status: 'paid', value: paid, fill: 'var(--color-paid)', stroke: 'var(--finance-paid-edge)' },
    { status: 'pending', value: pending, fill: 'var(--color-pending)', stroke: 'var(--finance-pending-edge)' }];
  const open = canOpen('facturas') ? () => onOpen('facturas') : undefined;
  return <Panel title="Cobros" description={`Facturas conciliables emitidas en el periodo · corte al ${date}`}>
    {count > 0 ? <>
      <ChartContainer config={receivables} className="finance-chart-surface mx-auto h-56 max-w-80">
        <PieChart accessibilityLayer>
          <ChartTooltip content={<AmountTooltip config={receivables} format={format} title={() => `Corte al ${date}`} nameKey="status" />} />
          <ChartLegend content={<ChartLegendContent nameKey="status" className="flex-wrap gap-x-3 gap-y-1" />} />
          <Pie data={series.filter(item => item.value > 0)} dataKey="value" nameKey="status" innerRadius="60%" outerRadius="90%"
            paddingAngle={paid && pending ? 3 : 0} cornerRadius={4} strokeWidth={1.5} cursor={open ? 'pointer' : undefined} onClick={open}
            isAnimationActive={animate} animationDuration={420}>
            <Label position="center" content={({viewBox}) => {
              if (!viewBox || !('cx' in viewBox)) return null;
              return <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                <tspan x={viewBox.cx} dy="-0.25em" className="fill-foreground text-xl font-bold tabular-nums">{Math.round(paid / total * 100)} %</tspan>
                <tspan x={viewBox.cx} dy="1.7em" className="fill-muted-foreground text-xs">Cobrado</tspan>
              </text>;
            }} />
          </Pie>
        </PieChart>
      </ChartContainer>
      <dl className="mt-1 grid grid-cols-2 gap-3 border-t pt-2 text-sm">
        <div><dt className="text-muted-foreground">Cobrados</dt><dd className="font-semibold tabular-nums wrap-anywhere" data-finance-chart-paid>{format(paid)}</dd></div>
        <div><dt className="text-muted-foreground">Pendientes</dt><dd className="font-semibold tabular-nums wrap-anywhere" data-finance-chart-pending>{format(pending)}</dd></div>
      </dl>
    </> : <p className="text-muted-foreground grid min-h-56 place-items-center text-center text-sm" role="status">Sin facturas conciliables en el periodo.</p>}
    <p className="text-muted-foreground mt-3 text-xs">Asiento vinculado único. Cobros registrados hasta el corte y pendiente sobre el importe a cobrar tras retenciones.
      {excluded > 0 && ` ${excluded} ${excluded === 1 ? 'factura excluida' : 'facturas excluidas'} por falta de un desglose verificable.`}</p>
  </Panel>;
}

/* Horizontal bars: @reui/c-chart-12. */
function ProjectChart({ projects, range, locale, format, animate, canOpen, onOpen }: Pick<ChartProps, 'projects' | 'range' | 'locale' | 'format' | 'animate' | 'canOpen' | 'onOpen'>) {
  const date = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
  const period = range.from && range.to ? `${date.format(new Date(range.from))} – ${date.format(new Date(range.to))}` : range.label;
  const projectLabel = (row: Project) => [row.code, row.name].filter(Boolean).join(' · ');
  const open = canOpen('proyecto');
  return <Panel title="Facturación por proyecto" description="Base sin IVA del desglose económico en el periodo."
    empty={projects.length ? undefined : 'Sin facturación por proyecto activo en el periodo.'}>
    <ChartContainer config={billed} className="finance-chart-surface h-60 w-full">
      <BarChart accessibilityLayer data={projects} layout="vertical" margin={{ right: 10 }} barCategoryGap="32%">
        <YAxis type="category" dataKey="id" tickFormatter={id => {
          const row = projects.find(project => project.id === id);
          return (row?.code || row?.name || '').slice(0, 12);
        }} tickLine={false} axisLine={false} width={78} />
        <XAxis type="number" hide />
        <ChartTooltip cursor={false} content={<AmountTooltip config={billed} format={format}
          title={id => { const row = projects.find(project => project.id === id); return <>{row ? projectLabel(row) : ''}<span className="text-muted-foreground block font-normal">{period}</span></>; }} />} />
        <Bar dataKey="amount" fill="var(--color-amount)" stroke="var(--finance-income-edge)" strokeWidth={1} radius={4} maxBarSize={23}
          cursor={open ? 'pointer' : undefined} onClick={open ? bar => onOpen('proyecto', (bar.payload as Project).id) : undefined}
          isAnimationActive={animate} animationDuration={400} />
      </BarChart>
    </ChartContainer>
    <ul className="mt-1 grid gap-1 border-t pt-2" aria-label="Desglose de los proyectos del gráfico">
      {projects.map(row => <li key={row.id} className="text-sm">
        {open ? <Button type="button" variant="ghost" size="sm" className="h-auto min-h-8 w-full justify-between gap-2 whitespace-normal text-start"
          onClick={() => onOpen('proyecto', row.id)}><span className="min-w-0 wrap-anywhere">{projectLabel(row)}</span><span className="shrink-0 tabular-nums">{format(row.amount)}</span></Button>
          : <div className="flex flex-wrap justify-between gap-2"><span>{projectLabel(row)}</span><span className="tabular-nums">{format(row.amount)}</span></div>}
      </li>)}
    </ul>
  </Panel>;
}

export function FinanceCharts(props: ChartProps) {
  const { months } = props;
  const [offset, setOffset] = useState(0);
  const end = months.length - offset;
  const rows = months.slice(Math.max(0, end - monthsPerPage), end);
  return <div className="@container">
    {months.length > monthsPerPage && <div className="mb-3 flex flex-wrap items-center justify-between gap-2" role="group" aria-label="Meses visibles en los gráficos">
      <span className="text-muted-foreground text-sm tabular-nums" aria-live="polite">{rows[0]?.tick} – {rows.at(-1)?.tick}</span>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={end <= monthsPerPage} onClick={() => setOffset(offset + monthsPerPage)}>Meses anteriores</Button>
        <Button type="button" size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(offset - monthsPerPage)}>Meses siguientes</Button>
      </div>
    </div>}
    <div className="grid grid-cols-1 gap-3 @min-[880px]:grid-cols-2">
      <MovementChart {...props} rows={rows} />
      <CollectionsChart {...props} />
      <MovementChart {...props} rows={rows} total />
      <ProjectChart {...props} />
    </div>
  </div>;
}
