import { useId, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Label, Pie, PieChart, Text, XAxis, YAxis, usePlotArea } from 'recharts';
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
  income: { label: 'Ingresos registrados', color: 'var(--chart-1)' },
  expense: { label: 'Gastos registrados', color: 'var(--chart-2)' },
} satisfies ChartConfig;
const trends = {
  incomeTotal: { label: 'Ingresos acumulados', color: flows.income.color },
  expenseTotal: { label: 'Gastos acumulados', color: flows.expense.color },
} satisfies ChartConfig;
const receivables = {
  paid: { label: 'Cobrados', theme: { light: 'var(--success)', dark: 'var(--success-foreground)' } },
  pending: { label: 'Pendientes', color: 'var(--warning)' },
} satisfies ChartConfig;
const billed = { amount: { label: 'Facturado sin IVA', color: flows.income.color } } satisfies ChartConfig;
const monthsPerPage = 12;

function Panel({ title, description, empty, center, children }: { title: string; description: string; empty?: string; center?: boolean; children: ReactNode }) {
  const id = useId();
  return <section aria-labelledby={id} className="min-w-0">
    <Card className="h-full gap-3">
      <CardHeader className={center ? 'items-center pb-0 text-center' : undefined}>
        <CardTitle id={id} role="heading" aria-level={2}>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex min-w-0 flex-1 flex-col">
        {empty ? <p className="text-muted-foreground grid min-h-56 place-items-center text-center text-sm" role="status">{empty}</p> : children}
      </CardContent>
    </Card>
  </section>;
}

function AmountTooltip({ config, format, title, nameKey, ...tooltipProps }: {
  config: ChartConfig; format: ChartProps['format']; title: (label: unknown) => ReactNode; nameKey?: string;
} & Omit<ComponentProps<typeof ChartTooltipContent>, 'title'>) {
  return <ChartTooltipContent {...tooltipProps} nameKey={nameKey} className="max-w-64 min-w-40 gap-2.5 wrap-anywhere" indicator="dot"
    labelFormatter={value => <div className="border-border/50 mb-0.5 border-b pb-2">{title(value)}</div>}
    formatter={(value, name) => {
      const series = config[String(name)];
      return <div className="flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-muted-foreground flex items-center gap-1.5">
          <span className="inline-block size-2.5 shrink-0 rounded-xs" style={{ backgroundColor: series ? `var(--color-${String(name)})` : undefined }} aria-hidden="true" />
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

/* @reui/c-chart-13. Combine the original paints without adding tooltip or legend series. */
const accumulated = ['incomeTotal', 'expenseTotal'] as const;
function AreaPaints({ id }: { id: string }) {
  const plot = usePlotArea();
  if (!plot || plot.width <= 0 || plot.height <= 0) return null;
  return <defs>{accumulated.map(key => {
    const color = `var(--color-${key})`, gradient = `${id}-${key}-gradient`, stripe = `${id}-${key}-stripe`;
    return <g key={key}>
      <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
        <stop offset="5%" stopColor={color} stopOpacity={0.5} />
        <stop offset="95%" stopColor={color} stopOpacity={0.05} />
      </linearGradient>
      <pattern id={stripe} patternUnits="userSpaceOnUse" width="6" height="6">
        <path d="M0,6 L6,0" stroke={color} strokeWidth="0.8" opacity="0.15" />
      </pattern>
      <pattern id={`${id}-${key}-fill`} x={plot.x} y={plot.y} width={plot.width} height={plot.height} patternUnits="userSpaceOnUse">
        <rect width={plot.width} height={plot.height} fill={`url(#${gradient})`} />
        <rect width={plot.width} height={plot.height} fill={`url(#${stripe})`} />
      </pattern>
    </g>;
  })}</defs>;
}

/* Grouped bars: @reui/c-chart-2. Independent accumulated areas: @reui/c-chart-13. */
function MovementChart({ rows, total, format, locale, animate, canOpen, onOpen }: Pick<ChartProps, 'format' | 'locale' | 'animate' | 'canOpen' | 'onOpen'> & {
  rows: Month[]; total?: boolean;
}) {
  const gradient = useId().replace(/:/g, '');
  const config = total ? trends : flows;
  const tickLabel = (key: string) => rows.find(row => row.key === key)?.tick ?? key;
  const rangeLabel = (key: unknown) => rows.find(row => row.key === key)?.label ?? String(key);
  const ticks = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const x = <XAxis dataKey="key" tickFormatter={tickLabel} tickLine={false} axisLine={false} tickMargin={total ? 8 : 10} minTickGap={14} />;
  const y = <YAxis width="auto" tickFormatter={value => ticks.format(value)} tickLine={false} axisLine={false} tickMargin={8} tickCount={5} />;
  const tooltip = <ChartTooltip cursor={false} content={<AmountTooltip config={config} format={format} title={rangeLabel} />} />;
  const legend = <ChartLegend content={<ChartLegendContent className="flex-wrap gap-x-3 gap-y-1" />} />;
  const sales = canOpen('facturas') ? () => onOpen('facturas') : undefined;
  const spend = canOpen('contabilidad') ? () => onOpen('contabilidad') : undefined;
  const margin = { top: total ? 20 : 10, right: 12, bottom: 4, left: 4 };
  return <Panel title={total ? 'Evolución económica' : 'Ingresos frente a gastos'}
    description={total ? 'Ingresos y gastos acumulados desde el inicio del periodo.' : 'Movimientos registrados agrupados por mes.'}
    empty={!rows.length ? 'Sin movimientos con fecha en el periodo.' : undefined}>
    <ChartContainer config={config} className="finance-chart-surface h-64 min-h-64 w-full flex-1">
      {total ? <AreaChart accessibilityLayer data={rows} margin={margin}>
        <AreaPaints id={gradient} />
        <CartesianGrid vertical={false} strokeDasharray="3 3" />{x}{y}{tooltip}{legend}
        <Area dataKey="incomeTotal" type="monotone" baseValue={0} fillOpacity={1} stroke="var(--color-incomeTotal)" strokeWidth={2}
          fill={`url(#${gradient}-incomeTotal-fill)`} activeDot={{ r: 5, fill: 'var(--color-incomeTotal)', onClick: sales, cursor: sales ? 'pointer' : undefined }} isAnimationActive={animate} animationDuration={400} />
        <Area dataKey="expenseTotal" type="monotone" baseValue={0} fillOpacity={1} stroke="var(--color-expenseTotal)" strokeWidth={2}
          fill={`url(#${gradient}-expenseTotal-fill)`} activeDot={{ r: 5, fill: 'var(--color-expenseTotal)', onClick: spend, cursor: spend ? 'pointer' : undefined }} isAnimationActive={animate} animationDuration={400} />
      </AreaChart> : <BarChart accessibilityLayer data={rows} margin={margin} barGap={4}>
        <CartesianGrid vertical={false} />{x}{y}{tooltip}{legend}
        <Bar dataKey="income" fill="var(--color-income)" radius={4}
          maxBarSize={24} cursor={sales ? 'pointer' : undefined} onClick={sales} isAnimationActive={animate} animationDuration={400} />
        <Bar dataKey="expense" fill="var(--color-expense)" radius={4}
          maxBarSize={24} cursor={spend ? 'pointer' : undefined} onClick={spend} isAnimationActive={animate} animationDuration={400} />
      </BarChart>}
    </ChartContainer>
    {!total && <LedgerLinks canOpen={canOpen} onOpen={onOpen} />}
  </Panel>;
}

const donutInnerRadius = 0.52;
function DonutTotal({ value }: { value: string }) {
  const plot = usePlotArea();
  const radius = plot ? Math.min(plot.width, plot.height) / 2 * donutInnerRadius : 0;
  const amount = useRef<SVGTSpanElement>(null);
  useLayoutEffect(() => {
    const span = amount.current;
    if (!span) return;
    span.style.removeProperty('font-size');
    const length = span.getComputedTextLength(), available = radius * 2 - 12;
    if (length > available && available > 0) {
      span.style.fontSize = `${parseFloat(getComputedStyle(span).fontSize) * available / length}px`;
    }
  }, [value, radius]);
  if (!plot) return null;
  const cx = plot.x + plot.width / 2, cy = plot.y + plot.height / 2;
  return <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle">
    <tspan ref={amount} data-finance-chart-collection-total x={cx} y={cy} className="fill-foreground text-3xl font-bold tabular-nums">{value}</tspan>
    <tspan x={cx} y={cy + 22} className="fill-muted-foreground text-xs">Total</tspan>
  </text>;
}

/* Donut with the original gradient, shadow and center label: @reui/c-chart-19. */
function CollectionsChart({ collections, locale, format, animate, canOpen, onOpen }: Pick<ChartProps, 'collections' | 'locale' | 'format' | 'animate' | 'canOpen' | 'onOpen'>) {
  const id = useId().replace(/:/g, '');
  const { paid, pending, cutoff, count, excluded } = collections;
  const total = paid + pending;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(cutoff));
  const series = [{ status: 'paid', value: paid, fill: 'var(--color-paid)' }, { status: 'pending', value: pending, fill: 'var(--color-pending)' }];
  const open = canOpen('facturas') ? () => onOpen('facturas') : undefined;
  return <Panel title="Cobros de facturas emitidas en el periodo" description={`Fecha de corte · ${date}`} center>
    {count > 0 ? <>
      <ChartContainer config={receivables} className="mx-auto aspect-square max-h-[280px] w-full max-w-[280px]">
        <PieChart accessibilityLayer>
          <defs>
            <filter id={`${id}-shadow`} x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="8" stdDeviation="5" floodOpacity="0.2" />
            </filter>
            {series.map(segment => <linearGradient key={segment.status} id={`${id}-${segment.status}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={segment.fill} stopOpacity={1} />
              <stop offset="100%" stopColor={segment.fill} stopOpacity={0.8} />
            </linearGradient>)}
          </defs>
          <ChartTooltip content={<AmountTooltip config={receivables} format={format} title={() => `Corte al ${date}`} nameKey="status" />} />
          <ChartLegend content={props => <ChartLegendContent {...props} nameKey="status" className="flex-wrap gap-x-3 gap-y-1"
            payload={props.payload?.map(item => ({ ...item, color: (item.payload as typeof series[number])?.fill ?? item.color }))} />} />
          <Pie data={series} dataKey="value" nameKey="status" innerRadius={`${donutInnerRadius * 100}%`} outerRadius="76%"
            paddingAngle={paid && pending ? 4 : 0} cornerRadius={8} stroke="var(--background)" strokeWidth={4} cursor={open ? 'pointer' : undefined} onClick={open}
            style={{ filter: `url(#${id}-shadow)` }} isAnimationActive={animate} animationDuration={420}>
            {series.map(segment => <Cell key={segment.status} fill={`url(#${id}-${segment.status})`} />)}
            <Label content={<DonutTotal value={format(total)} />} />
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
  const surface = useRef<HTMLDivElement>(null);
  const [axisWidth, setAxisWidth] = useState(104);
  useLayoutEffect(() => {
    const node = surface.current;
    if (!node) return;
    const resize = () => setAxisWidth(Math.max(88, Math.min(176, Math.round(node.clientWidth * 0.43))));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    return () => observer.disconnect();
  }, [projects.length]);
  const date = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
  const amounts = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const period = range.from && range.to ? `${date.format(new Date(range.from))} – ${date.format(new Date(range.to))}` : range.label;
  const projectLabel = (row: Project) => [row.code, row.name].filter(Boolean).join(' · ');
  const open = canOpen('proyecto');
  return <Panel title="Facturación por proyecto" description="Base sin IVA del desglose económico en el periodo."
    empty={projects.length ? undefined : 'Sin facturación por proyecto activo en el periodo.'}>
    <div ref={surface} className="min-w-0"><ChartContainer config={billed} className="finance-chart-surface h-60 w-full">
      <BarChart accessibilityLayer data={projects} layout="vertical" margin={{ left: 4, right: 20 }} barCategoryGap="30%">
        <YAxis type="category" dataKey="id" tickLine={false} tickMargin={10} axisLine={false} width={axisWidth} interval={0}
          tick={({ x, y, payload }) => {
            const row = projects.find(project => project.id === payload.value);
            if (!row) return null;
            return <g aria-label={projectLabel(row)}>
              <title>{projectLabel(row)}</title>
              {row.code && <Text x={x} y={row.name ? y - 2 : y} textAnchor="end" verticalAnchor={row.name ? 'end' : 'middle'}
                width={axisWidth - 10} maxLines={1} style={{ fontSize: 12, fontWeight: 600, fontFamily: 'Moderno ReUI Inter, sans-serif' }}>{row.code}</Text>}
              {row.name && <Text x={x} y={row.code ? y + 1 : y} textAnchor="end" verticalAnchor={row.code ? 'start' : 'middle'}
                width={axisWidth - 10} maxLines={1} style={{ fontSize: 11, fontFamily: 'Moderno ReUI Inter, sans-serif' }}>{row.name}</Text>}
            </g>;
          }} />
        <XAxis type="number" tickLine={false} tickMargin={10} axisLine={false} tickCount={3} minTickGap={12}
          interval="preserveStartEnd" tickFormatter={value => amounts.format(value)} />
        <ChartTooltip cursor={false} content={<AmountTooltip config={billed} format={format}
          title={id => { const row = projects.find(project => project.id === id); return <>{row ? projectLabel(row) : ''}<span className="text-muted-foreground block font-normal">{period}</span></>; }} />} />
        <Bar dataKey="amount" fill="var(--color-amount)" radius={2} maxBarSize={23}
          cursor={open ? 'pointer' : undefined} onClick={open ? bar => onOpen('proyecto', (bar.payload as Project).id) : undefined}
          isAnimationActive={animate} animationDuration={400} />
      </BarChart>
    </ChartContainer></div>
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
    <div className="grid min-w-0 grid-cols-1 gap-3 @min-[880px]:grid-cols-[minmax(0,1.5fr)_minmax(300px,1fr)]">
      <MovementChart {...props} rows={rows} />
      <CollectionsChart {...props} />
      <MovementChart {...props} rows={rows} total />
      <ProjectChart {...props} />
    </div>
  </div>;
}
