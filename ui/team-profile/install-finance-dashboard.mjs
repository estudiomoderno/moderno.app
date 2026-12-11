import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('Se necesita la licencia ReUI Pro del entorno.');
const origin = 'https://reui.io';
let url = new URL('/r/base-nova/dashboard-7.json', origin), response;
for (let attempt = 0; attempt < 4; attempt++) {
  response = await fetch(url, { headers: { Authorization: 'Bearer ' + license }, redirect: 'manual' });
  if (![301, 302, 307, 308].includes(response.status)) break;
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
}
if (!response?.ok) throw Error(`Registro ReUI Dashboard 7: HTTP ${response?.status}`);
const block = await response.json();
if (block.name !== 'dashboard-7') throw Error('El registro no devolvió Dashboard 7.');

function original(path, expected) {
  const code = block.files?.find(file => file.path === path)?.content;
  if (!code || createHash('sha256').update(code).digest('hex') !== expected) throw Error('Cambió el original de Dashboard 7: ' + path);
  return code;
}
function between(source, start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw Error('Cambió la composición original de Dashboard 7: ' + start);
  return source.slice(from, to);
}

const page = original('page.tsx', '7446cd6cc921fb9f34bbd38a889b088d5b13117c23d716d856e88b2a5e6695fa');
const shell = original('revenue-dashboard.tsx', 'dce94b5a643891b1bcdebc0b1f7295effca80c62c37dceefd0702f7064b2380c');
const actions = original('header-actions.tsx', '81887bab37498249fad0f94d5a9ed7c6e2bb42a40bf0328ab06448af9f3e300b');
const dateRange = original('date-range-picker.tsx', '932295df87e3bd8c89ba2c54a7be85c54de5074054b8827583f047e4c119b4be');
const metrics = original('metric-panel.tsx', '717534345cc3edf57c58b2337dd85dcc3bc61df6bd255a589dddf27860353bb2');
const icon = original('icon-container.tsx', '528b182e44bde54ddf96a373c19e864d95c3b5d5adc7c246aefa284a9d55cddc');
const folder = new URL('./licensed/finance-dashboard/', import.meta.url);
await mkdir(folder, { recursive: true, mode: 0o700 });

const reui = code => code.replace(/@\/components\/(ui|reui)\//g, '../../vendor/reui/');
const pageOpen = between(page, '    <main', '      <RevenueDashboard');
const headerOpen = between(shell, '    <div className="bg-background', '          <HeaderActions')
  .replace('aria-label="Retail pulse header"', 'aria-label="Cabecera del resumen financiero"')
  .replace('id="page-heading"', 'id="finance-summary-heading"')
  .replace('Retail Pulse', 'Resumen financiero')
  .replace('Monday, Aug 04, 2025', '{sourceLabel}')
  .replace(between(shell, '            <span\n              aria-hidden\n              className="bg-muted-foreground/40 hidden size-1 shrink-0 rounded-full md:block"', '          </div>\n          <HeaderActions'), '')
  .replaceAll('sm:', '@min-[34rem]:')
  .replace('pb-1 @min-[34rem]:flex-row @min-[34rem]:items-center', 'pb-1 @min-[28rem]:flex-row @min-[28rem]:items-center');
const actionOpen = between(actions, '    <div className="flex shrink-0', '      <DateRangePicker');
const trigger = between(dateRange, '      <PopoverTrigger', '      <PopoverContent')
  .replace('            variant="outline"', '            variant="outline"\n            aria-label={`Periodo del resumen: ${committedRange.label}`}\n            data-finance-period-trigger')
  .replace('{formatReportRange(committedRange)}', '{committedRange.label}');
const presetButtons = between(dateRange, '            <div className="border-border flex flex-wrap', '            <Calendar')
  .replace('REPORT_RANGE_PRESETS', 'options')
  .replace('selectedPresetId === preset.id', 'draft === preset.value')
  .replace('key={preset.id}', 'key={preset.value}\n                    aria-pressed={selected}')
  .replace('setDraftRange(preset.range)', 'setDraft(preset.value)');
const footer = between(dateRange, '          <div className="border-border flex items-center justify-between', '        </div>\n      </PopoverContent>')
  .replace(between(dateRange, '            <Button\n              type="button"\n              size="sm"\n              variant="outline"\n              onClick={() => setDraftRange(MONTH_TO_DATE)}', '            <div className="flex items-center gap-2">'), '')
  .replace('justify-between', 'justify-end')
  .replace('setDraftRange(committedRange)', 'setDraft(committedRange.value)')
  .replace('                Cancel', '                Cancelar')
  .replace('                Apply', '                Aplicar');
const metricGrid = between(metrics, 'export function MetricGrid()', 'function MetricPanel')
  .replace('MetricGrid()', 'MetricGrid({ metrics }: { metrics: SummaryMetric[] })')
  .replace('grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:gap-3', 'grid gap-2 @min-[34rem]:grid-cols-2 @min-[52rem]:grid-cols-3 @min-[66rem]:grid-cols-5 xl:gap-3')
  .replace('{METRICS.map', '{metrics.map')
  .replace('<Frame key={metric.id}>', '<Frame key={metric.id} data-finance-kpi={metric.id} className="min-w-0">');
const metric = metrics.slice(metrics.indexOf('function MetricPanel'))
  .replace('metric: MetricCard', 'metric: SummaryMetric')
  .replace('  const max = Math.max(...metric.sparkline)\n\n', '')
  .replace('{metric.icon}', '{metricIcons[metric.id]}')
  .replace('className="block truncate text-sm font-medium"', 'data-finance-kpi-label className="block text-sm font-medium"')
  .replace('className="text-muted-foreground block truncate text-xs"', 'className="text-muted-foreground block text-xs"')
  .replace(between(metrics, '        <Badge variant={TONE_BADGES[metric.tone]}>', '      </div>\n\n      <div className="grid'), '')
  .replace('className="text-xl font-semibold tracking-tight tabular-nums"', 'data-finance-kpi-amount className="text-xl font-semibold tracking-tight tabular-nums whitespace-nowrap data-[negative=true]:text-destructive" data-negative={metric.negative || undefined}')
  .replace(between(metrics, '        <div className="flex h-10 items-end gap-0.5"', '      </div>\n    </FramePanel>'), '');

await writeFile(new URL('icon-container.tsx', folder), reui(icon), {mode:0o600});
await writeFile(new URL('dashboard.tsx', folder), `// ReUI Pro Dashboard 7 · Base Nova · licensed Moderno.app end product.
import { useState } from "react"
import { CircleDollarSign, Clock3, FileText, ReceiptText, Wallet } from "lucide-react"
import { Button } from "../../vendor/reui/button"
import { Frame, FramePanel } from "../../vendor/reui/frame"
import { Popover, PopoverContent, PopoverTrigger } from "../../vendor/reui/popover"
import { IconPlaceholder } from "../../icon-placeholder"
import { IconContainer } from "./icon-container"

type Period = { value: string; label: string }
type SummaryMetric = { id: "income" | "paid" | "pending" | "expense" | "result"; title: string; detail: string; value: string; negative?: boolean }
export type DashboardProps = {
  sourceLabel: string; period: Period; options: Period[]; metrics: SummaryMetric[];
  onPeriodChange: (value: string) => void; container?: HTMLElement;
}
const metricIcons = {
  income: <FileText aria-hidden="true" />, paid: <CircleDollarSign aria-hidden="true" />,
  pending: <Clock3 aria-hidden="true" />, expense: <ReceiptText aria-hidden="true" />,
  result: <Wallet aria-hidden="true" />,
}

function PeriodPicker({ period: committedRange, options, container, onPeriodChange }: Pick<DashboardProps, "period" | "options" | "container" | "onPeriodChange">) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(committedRange.value)
  function handleOpenChange(next: boolean) {
    if (next) setDraft(committedRange.value)
    setOpen(next)
  }
  function handleApply() {
    setOpen(false)
    if (draft !== committedRange.value) onPeriodChange(draft)
  }
  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
${trigger}      <PopoverContent align="end" className="w-60 max-w-[calc(100vw-2rem)] p-0" container={container}>
        <div className="flex flex-col">
${presetButtons.replace('border-border flex flex-wrap gap-1 border-b p-2 sm:flex-col sm:border-r sm:border-b-0', 'flex max-h-64 flex-col gap-1 overflow-y-auto p-2')}${footer}        </div>
      </PopoverContent>
    </Popover>
  )
}

${metricGrid}${metric}

export function FinanceDashboard({ sourceLabel, metrics, ...control }: DashboardProps) {
  return (
${pageOpen.replace('<main', '<div').replace('min-h-svh', 'min-w-0').replace('page-heading', 'finance-summary-heading')}${headerOpen.replace('min-h-svh', 'min-w-0').replace('max-w-7xl', '@container max-w-7xl')}${actionOpen}      <PeriodPicker {...control} />
    </div>
        </header>
        <MetricGrid metrics={metrics} />
        <slot name="analytics" />
      </div>
    </div>
    </div>
  )
}
`, {mode:0o600});
