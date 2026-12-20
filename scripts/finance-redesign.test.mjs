import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const html=await readFile(new URL('../app/index.html',import.meta.url),'utf8');
const navigation=await readFile(new URL('../app/page-breadcrumbs.js',import.meta.url),'utf8');
const css=await readFile(new URL('../app/brand/finance-ui.css',import.meta.url),'utf8');
const component=await readFile(new URL('../ui/team-profile/finance-grid.tsx',import.meta.url),'utf8');
const componentCss=await readFile(new URL('../ui/team-profile/component.css',import.meta.url),'utf8');
const bridge=await readFile(new URL('../app/finance-grid.js',import.meta.url),'utf8');
const iconPlaceholder=await readFile(new URL('../ui/team-profile/icon-placeholder.tsx',import.meta.url),'utf8');

test('Finance exposes exactly the five existing sections in the approved order',()=>{
 const match=navigation.match(/const finance=\[([\s\S]*?)\];/);
 assert.ok(match);
 assert.deepEqual([...match[1].matchAll(/view:'([^']+)'/g)].map(item=>item[1]),['informes','facturas','contabilidad','presupuestos','prevision']);
 assert.deepEqual([...match[1].matchAll(/label:'([^']+)'/g)].map(item=>item[1]),['Resumen','Ventas','Gastos','Presupuestos','Previsión']);
 assert.match(navigation,/if\(state\.view==='facturas'\)return 'Nueva factura'/);
 assert.match(navigation,/if\(state\.view==='contabilidad'&&ModernoExpenseSheet\.allowed\(\)\)return 'Nuevo gasto'/);
 assert.match(navigation,/\['informes','presupuestos','prevision'\]\.includes\(state\.view\).*'Nuevo presupuesto'/s);
});

test('summary period helpers normalize legacy dates without mutating records',()=>{
 const start=html.indexOf('function financeDateISO('),end=html.indexOf('function vInformes(',start);
 const state={financeSummaryPeriod:'year:2026'};
 const context=vm.createContext({state,Date});
 vm.runInContext(html.slice(start,end),context);
 const legacy={date:'19/11/2026'};
 const before=JSON.stringify(legacy);
 assert.equal(context.financeDateISO(legacy.date),'2026-11-19');
 const range=context.financeSummaryRange();
 assert.equal(context.financeInRange(legacy.date,range),true);
 assert.equal(context.financeInRange('31/12/2025',range),false);
 state.financeSummaryPeriod='range:2026-11-19:2026-11-19';
 assert.equal(context.financeSummaryRange().label,'19/11/2026');
 assert.equal(context.financeInRange(legacy.date,context.financeSummaryRange()),true);
 state.financeSummaryPeriod='range:2026-11-20:';
 assert.equal(context.financeInRange(legacy.date,context.financeSummaryRange()),false);
 state.financeSummaryPeriod='range::2026-11-19';
 assert.equal(context.financeInRange(legacy.date,context.financeSummaryRange()),true);
 for(const invalid of ['range:2026-11-20:2026-11-19','range:2026-02-29:2026-03-01']){
  state.financeSummaryPeriod=invalid;
  assert.equal(context.financeSummaryRange().mode,'year:'+new Date().getFullYear());
 }
 assert.equal(JSON.stringify(legacy),before);
});

test('summary presents five indicators and chart data without the secondary report blocks',()=>{
 const block=html.slice(html.indexOf('function vInformes('),html.indexOf('function vDocs('));
 for(const label of ['Facturado','Cobrado','Pendiente de cobro','Gastos','Resultado económico'])assert.match(block,new RegExp(label));
 assert.doesNotMatch(block,/retLabel\(|IVA acumulada|IRPF acumulada|Pipeline|Trazabilidad|Más análisis/);
 assert.match(block,/data-finance-summary-charts=/);
 assert.match(block,/financeSummaryCharts\(range,entries,periodEntries,ventaEstimada\(\)\.rows\)/);
 assert.match(block,/data-ai-panel-ready="true"/);
});

test('sales and expenses use the exact ReUI data grid and Filters composition without an actions column',()=>{
 const block=html.slice(html.indexOf('function financeGridComponentData('),html.indexOf('function invoiceListHtml()'));
 assert.match(block,/entry\.kind==="out"/);
 assert.match(block,/finance-reui-grid-host/);
 for(const primitive of ['DataGrid','DataGridColumnHeader','DataGridScrollArea','DataGridTableVirtual','Filters','CardHeader','CardContent'])assert.match(component,new RegExp(primitive));
 for(const label of ['Factura','Estado','Cliente','Proyecto','Importe \\(con IVA\\)','Total filtrado'])assert.match(component,new RegExp(label));
 assert.match(block,/dueDate:String\(financeDateISO\(row\.e\?\.due/);
 assert.match(component,/folder-simple-star-light\.svg/);
 assert.doesNotMatch(component,/title="Acciones"|>Acciones<|finance-grid-actions/);
 assert.match(bridge,/mountFinanceGrid/);
});

test('Finance navigation styles cover desktop, tablet, mobile and reduced motion',()=>{
 assert.match(css,/@media screen and \(max-width: 900px\)/);
 assert.match(css,/@media screen and \(max-width: 600px\)/);
 assert.match(componentCss,/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
 assert.match(css,/--finance-assistant-width:\s*0px/);
});

test('invoice grid copies the supplied Card and filter composition classes exactly',()=>{
 assert.match(component,/Card className="finance-ledger w-full gap-0 p-0"/);
 assert.match(component,/CardHeader className="finance-ledger-header flex items-center justify-between gap-3 px-4 py-2"/);
 assert.match(component,/CardTitle className="truncate text-sm font-medium"/);
 assert.match(component,/CardDescription className="truncate text-xs tabular-nums"/);
 assert.match(component,/CardAction className="finance-ledger-controls flex shrink-0 items-center gap-2"/);
 assert.match(component,/variant="advanced"[\s\S]*advancedMode="popover"[\s\S]*advancedAlign="end"/);
 assert.match(component,/createFilterQuery<unknown>\(/);
 for(const id of ['initial-status','initial-date'])assert.match(component,new RegExp(id));
 assert.match(component,/useState<FilterQuery>\(initialQuery \?\? seed\)/);
 assert.match(component,/Button[\s\S]*variant="ghost"[\s\S]*disabled=\{query === seed\}/);
 assert.match(component,/>\s*Restablecer\s*</);
 assert.match(component,/DataGridScrollArea[\s\S]*DataGridTableVirtual/);
 assert.match(component,/manualPagination:\s*true/);
 assert.doesNotMatch(component,/DataGridPagination|finance-ledger-footer/);
 assert.match(component,/data-finance-filtered-total/);
 assert.match(component,/useLayoutEffect/);
 assert.match(component,/ResizeObserver/);
 assert.match(component,/viewportBottom - top - gutter/);
 assert.match(component,/FilterValueDisplayContext/);
 assert.match(component,/function StackedTones/);
 assert.match(component,/function TermReach/);
 assert.match(component,/function isIncomplete/);
 assert.match(component,/function matches\(/);
 assert.match(component,/SPANISH_FILTER_LABELS/);
 assert.match(component,/SPANISH_OPERATORS/);
 assert.match(component,/FilterDateEditor/);
 assert.match(component,/<Calendar[\s\S]*mode="single"[\s\S]*locale=\{es\}/);
 assert.match(component,/data: \{ advancedStatic: true \}/);
 assert.match(component,/filters-advanced-footer.*hidden/);
 assert.match(component,/dateField\("date", "Fecha", "is"\)/);
 for(const size of [125,110,134,79,104])assert.match(component,new RegExp(`size: ${size}`));
});

test('the exact ReUI filters render their requested Lucide icons',()=>{
 assert.match(iconPlaceholder,/ListFilterIcon/);
 assert.match(iconPlaceholder,/ListFilterPlusIcon/);
 assert.doesNotMatch(iconPlaceholder,/\|\|\s*CheckIcon/);
});

function chartContext(){
 const first=html.indexOf('function financeDateISO('),last=html.indexOf('function vInformes(',first);
 const collect=html.slice(html.indexOf('function aCobrar('),html.indexOf('function cobrado('));
 const context=vm.createContext({APP_LOCALE:()=> 'es-ES'});
 vm.runInContext(html.slice(first,last)+collect,context);
 return context;
}

test('Finance charts retain older historical months, negative adjustments and the real period bounds',()=>{
 const ctx=chartContext();
 const entries=[{kind:'in',amount:120,date:'12/02/2023'},{kind:'out',amount:40,date:'2023-02-25'},
  {kind:'in',amount:-20,date:'2025-01-03'},{kind:'out',amount:50,date:'2025-01-10'},
  {kind:'out',amount:900,date:'2025-02-31'},{kind:'in',amount:700,date:''}];
 const before=JSON.stringify(entries);
 const months=ctx.financeChartMonths(entries,{from:'',to:''});
 assert.equal(months.length,24);
 assert.equal(months[0].key,'2023-02');
 assert.equal(months[0].label,'01/02/2023 – 28/02/2023');
 assert.equal(months[1].income,0);
 assert.equal(months.at(-1).income,-20);
 assert.equal(months.at(-1).incomeTotal,100);
 assert.equal(months.at(-1).expenseTotal,90);
 const clipped=ctx.financeChartMonths(entries.slice(2,4),{from:'2025-01-02',to:'2025-01-19'});
 assert.equal(clipped[0].label,'02/01/2025 – 19/01/2025');
 assert.equal(JSON.stringify(entries),before);
});

test('Collections only split verifiable amounts in the issue cohort, using the existing retention rule',()=>{
 const ctx=chartContext();
 const invoices=['partial','late','legacy','double','missing','undated','overpaid','old'].map(ref=>({ref,date:ref==='old'?'2024-12-30':'2025-03-20'}));
 const entry=(link,extras={})=>({kind:'in',link,amount:121,base:100,...extras});
 const rows=[
  entry('partial',{irpf:15,cobros:[{amount:25.5,date:'2025-04-15'}]}),
  entry('late',{status:'cobr',cobros:[{amount:121,date:'2026-01-01'}]}),
  entry('legacy',{status:'cobr'}),entry('double'),entry('double'),
  entry('undated',{cobros:[{amount:30,date:'2025-02-30'}]}),
  entry('overpaid',{cobros:[{amount:122,date:'2025-04-10'}]}),
  entry('old',{cobros:[{amount:121,date:'2025-05-01'}]}),
  entry('partial',{kind:'out'}),
 ];
 const before=JSON.stringify([invoices,rows]);
 const split=ctx.financeChartCollections(invoices,rows,{from:'2025-01-01',to:'2025-12-31'},'2026-02-12');
 assert.equal(split.count,2);
 assert.equal(split.excluded,5);
 assert.equal(split.paid,25.5);
 assert.equal(split.pending,201.5);
 assert.equal(split.cutoff,'2025-12-31');
 assert.equal(JSON.stringify([invoices,rows]),before);
});
