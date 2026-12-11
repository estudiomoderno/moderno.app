import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('Se necesita la licencia ReUI Pro del entorno.');
const origin = 'https://reui.io';
let url = new URL('/r/base-nova/chart-21.json', origin), response;
for (let attempt = 0; attempt < 4; attempt++) {
  response = await fetch(url, { headers: { Authorization: 'Bearer ' + license }, redirect: 'manual' });
  if (![301, 302, 307, 308].includes(response.status)) break;
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
}
if (!response?.ok) throw Error(`Registro ReUI Cashflow Trend: HTTP ${response?.status}`);
const block = await response.json();
if (block.name !== 'chart-21') throw Error('El registro no devolvió Cashflow Trend.');

function original(path, expected) {
  const code = block.files?.find(file => file.path === path)?.content;
  if (!code || createHash('sha256').update(code).digest('hex') !== expected) throw Error('Cambió el original de Cashflow Trend: ' + path);
  return code;
}
function between(source, start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw Error('Cambió la composición original de Cashflow Trend: ' + start);
  return source.slice(from, to);
}
const frame = original('chart.tsx', '92dd72095d8308091d5878385a2228facfd3165b4d5e9820fa20f437c36e45d2');
const toolbar = original('cashflow-toolbar.tsx', '58720e93feed57a7f5251ea6918229677d2c158a79f64b1c9b69ff1e3256b3b5');
const stats = original('cashflow-stats.tsx', '5b3175910e01d6f03c39b887af1b9d89371f3558e23b3541bb610dc12b56bfae');
const flows = original('flows-chart.tsx', '4e619d8c44118a26136be827ee197b6a8bfc8349c30034bae9e1b252c5124e6d');
const parts = original('plot-parts.tsx', 'd66448ad8cc258057af3a208091144e12351c3189cf7d78d0dbcc1c006563a6f');
const faces = original('value-faces.tsx', '2f094837cc20d737a8bae87946961c4b25772182c656cd65b00803957fee5b2f');
const data = original('data.ts', 'd32c98ddcc3cca9218f9f4e6876a4512796432bbe81fcc87060d00da1ca3aca1');

const title = between(frame, '    <Frame\n', '        <CashflowToolbar')
  .replace('className="@container w-full max-w-5xl min-w-0"', 'className="@container mx-auto w-full max-w-5xl min-w-0"')
  .replace('<FrameTitle>Cash Flow</FrameTitle>', '<FrameTitle role="heading" aria-level={1}>Previsión de cobros</FrameTitle>')
  .replace('{windowCaption(rangeKey)}', 'Hitos pendientes de facturar por fecha prevista');
const choice = between(toolbar, 'function ChoiceMenu', '/** An icon button')
  .replace('  detailOf,', '  container,')
  .replace('  detailOf?: (value: T) => string', '  container?: HTMLElement')
  .replace('        {UI_ICONS.chevron}', '        <ChevronDown className="text-muted-foreground" aria-hidden="true" />')
  .replace('                {detailOf && (\n                  <span className="text-muted-foreground ms-auto ps-6 text-xs tabular-nums">\n                    {detailOf(option.value)}\n                  </span>\n                )}\n', '')
  .replace('            aria-label={`${title}: ${current.label}`}', '            aria-label={`${title}: ${current.label}`}\n            data-finance-forecast-period')
  .replace('<DropdownMenuContent align="start" className="w-auto">', '<DropdownMenuContent align="start" className="w-auto" container={container}>');
const stat = between(stats, 'function Stat(', 'export function StatStrip');
const chartConfig = between(data, 'export const chartConfig', '  outflow: {\n    label: "Cash Out"')
  .replace('export const chartConfig', 'const chartConfig')
  .replace('Cash In', 'Entradas previstas') + '} satisfies ChartConfig';
const columns = between(flows, '      <ChartContainer\n        config={chartConfig}\n        initialDimension={{ width, height: BOTTOM_HEIGHT }}', '    </>\n  )')
  .replace('        initialDimension={{ width, height: BOTTOM_HEIGHT }}\n', '')
  .replace('cn(CHART_CLASS, "h-52")', 'cn(CHART_CLASS, "finance-chart-surface h-52")')
  .replace('          syncId={syncId}\n', '')
  .replace('            width={axisWidth}\n            domain={[flowTicks[0], flowTicks[4]]}\n            ticks={flowTicks}', '            width={56}')
  .replace('<FlowsReadout period={item.payload as Period} />', '<ForecastReadout period={item.payload as ForecastMonth} format={format} />')
  .replace('            shape={renderColumnUp}', '            shape={props => props.payload.inflow < 0 ? renderColumnDown(props) : renderColumnUp(props)}')
  .replace(between(flows, '          <Bar\n            dataKey="outflow"', '        </ComposedChart>\n      </ChartContainer>'), '');

const folder = new URL('./licensed/finance-forecast/', import.meta.url);
await mkdir(folder, { recursive: true, mode: 0o700 });
const marks = between(parts, 'export const CHART_CLASS', '/** The smallest friendly step')
  + between(parts, '/** Joins a mark', '/** Draws nothing; a bar')
  + parts.slice(parts.indexOf('/** The full-height column'));
const valueFaces = between(faces, 'export const CAP_BOX', 'export function TrendBadge')
  .replace('LayerKey |', '"inflow" | "outflow" | "net" | "balance" | "reserve" |');
await writeFile(new URL('plot-parts.tsx', folder), `import { createContext, useContext, useLayoutEffect, useRef, type CSSProperties } from "react"
import { cn } from "cn"
import { Rectangle, useActiveTooltipLabel, useChartHeight, usePlotArea, type BarShapeProps, type XAxisTickContentProps } from "recharts"
import { CAP_BOX, LineKey, type SwatchKey } from "./value-faces"
${marks}`, {mode:0o600});
await writeFile(new URL('value-faces.tsx', folder), `import { cn } from "cn"
${valueFaces}`, {mode:0o600});
await writeFile(new URL('cashflow-forecast.tsx', folder), `// ReUI Pro Cashflow Trend · Base Nova · licensed Moderno.app end product.
import { useId, type ReactNode } from "react"
import { CalendarIcon, ChevronDown } from "lucide-react"
import { cn } from "cn"
import { Bar, CartesianGrid, ComposedChart, ReferenceLine, XAxis, YAxis } from "recharts"
import { Button } from "../../vendor/reui/button"
import { ButtonGroup } from "../../vendor/reui/button-group"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../vendor/reui/dropdown-menu"
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "../../vendor/reui/frame"
import { ChartContainer, ChartStyle, ChartTooltip, ChartTooltipContent, type ChartConfig } from "../../finance-summary/chart"
import { CHART_CLASS, PeriodTick, PlotContext, Readout, renderBand, renderColumnDown, renderColumnUp } from "./plot-parts"
import { CAP_BOX, CAP_TRUNCATE, LineKey } from "./value-faces"

type Period = { value: string; label: string }
type ForecastMonth = { key: string; label: string; caption: string; inflow: number; count: number }
export type ForecastProps = {
  period: Period; options: Period[]; months: ForecastMonth[]; total: number; undated: number;
  locale: string; format: (value: number) => string; container?: HTMLElement;
  onPeriodChange: (value: string) => void; onDetails: () => void;
}
${chartConfig}
const BOTTOM_MARGIN = { top: 12, right: 8, bottom: 0, left: 0 }
const edges = "border-b @lg:border-e @lg:border-b-0"

${choice}${stat}
function ForecastReadout({ period, format }: { period: ForecastMonth; format: ForecastProps["format"] }) {
  return <Readout caption={period.caption} rows={[{key:"inflow", swatch:"inflow", label:"Entradas previstas", value:format(period.inflow)}]} />
}

function ForecastChart({ periods, format, locale }: { periods: ForecastMonth[]; format: ForecastProps["format"]; locale: string }) {
  const barSize = periods.length > 6 ? 16 : 24
  const ticks = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 })
  const formatTick = (amount: number) => ticks.format(amount)
  return <PlotContext.Provider value={{count:periods.length, latest:periods.at(-1)?.label ?? "", revealing:false, stagger:0, join:()=>{}}}>
${columns}  </PlotContext.Provider>
}

export function CashflowForecast({ period, options, months, total, undated, format, locale, onPeriodChange, onDetails, container }: ForecastProps) {
  const chartId = "chart-" + useId().replace(/[^a-zA-Z0-9]/g, "")
  const icons = Object.fromEntries(options.map(option => [option.value, <CalendarIcon aria-hidden="true" />]))
  return (
${title}        <div className="flex flex-wrap items-center gap-2">
          <ButtonGroup aria-label="Periodo de previsión">
            <ChoiceMenu title="Periodo de previsión" value={period.value} options={options} icons={icons} onChange={onPeriodChange} container={container} />
          </ButtonGroup>
          <Button type="button" variant="outline" size="sm" onClick={onDetails}>Ver detalle de cobros</Button>
        </div>
      </FrameHeader>
      <FramePanel className="p-0">
        <div className="grid @lg:grid-cols-[minmax(0,1.35fr)_repeat(2,minmax(0,1fr))]">
          <Stat focal edge={edges} label="Entradas previstas" value={<span data-finance-forecast-total>{format(total)}</span>} meta="Hitos con fecha prevista" />
          <Stat edge={edges} label="Salidas previstas" value="Sin datos" meta="Sin previsión de pagos" />
          <Stat edge="" label="Saldo al cierre" value="Sin datos" meta="Requiere saldo de apertura y salidas" />
        </div>
      </FramePanel>
      <FramePanel>
        {months.length ? <>
          <div className="text-muted-foreground flex items-center gap-2 text-sm"><LineKey layer="inflow" />Entradas previstas por mes</div>
          <ForecastChart periods={months} format={format} locale={locale} />
        </> : <p className="text-muted-foreground p-4 text-sm" role="status">Sin hitos con fecha prevista en el periodo.</p>}
        {undated !== 0 && <p className="text-muted-foreground pt-2 text-xs tabular-nums">Hitos sin fecha prevista · {format(undated)}</p>}
      </FramePanel>
    </Frame>
  )
}
`, {mode:0o600});
