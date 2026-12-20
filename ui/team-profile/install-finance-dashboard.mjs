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

const metrics = original('metric-panel.tsx', '717534345cc3edf57c58b2337dd85dcc3bc61df6bd255a589dddf27860353bb2');
const icon = original('icon-container.tsx', '528b182e44bde54ddf96a373c19e864d95c3b5d5adc7c246aefa284a9d55cddc');
const folder = new URL('./licensed/finance-dashboard/', import.meta.url);
await mkdir(folder, { recursive: true, mode: 0o700 });

const reui = code => code.replace(/@\/components\/(ui|reui)\//g, '../../vendor/reui/');
const metricGrid = between(metrics, 'export function MetricGrid()', 'function MetricPanel')
  .replace('MetricGrid()', 'MetricGrid({ metrics }: { metrics: SummaryMetric[] })')
  .replace('grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:gap-3', 'grid gap-2 @min-[34rem]:grid-cols-2 @min-[52rem]:grid-cols-3 @min-[66rem]:grid-cols-5 xl:gap-3')
  .replace('{METRICS.map', '{metrics.map')
  .replace('<Frame key={metric.id}>', '<Card key={metric.id} data-finance-kpi={metric.id} className="min-w-0">')
  .replace('</Frame>', '</Card>');
const metric = metrics.slice(metrics.indexOf('function MetricPanel'))
  .replaceAll('FramePanel', 'CardContent')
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
import { CircleDollarSign, Clock3, FileText, ReceiptText, Wallet } from "lucide-react"
import { Card, CardContent } from "../../vendor/reui/card"
import { IconContainer } from "./icon-container"

type SummaryMetric = { id: "income" | "paid" | "pending" | "expense" | "result"; title: string; detail: string; value: string; negative?: boolean }
export type DashboardProps = { metrics: SummaryMetric[] }
const metricIcons = {
  income: <FileText aria-hidden="true" />, paid: <CircleDollarSign aria-hidden="true" />,
  pending: <Clock3 aria-hidden="true" />, expense: <ReceiptText aria-hidden="true" />,
  result: <Wallet aria-hidden="true" />,
}

${metricGrid}${metric}

export function FinanceDashboard({ metrics }: DashboardProps) {
  return (
    <div className="bg-background text-foreground @container flex w-full min-w-0 flex-col gap-4">
      <MetricGrid metrics={metrics} />
      <slot name="analytics" />
    </div>
  )
}
`, {mode:0o600});
