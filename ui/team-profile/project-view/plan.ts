import type { Plan } from './model'

export type CadLayer = { name: string; color: string }
type Reader = { pages: number; metadata?: { layers: CadLayer[] }; render(page: number, target: HTMLCanvasElement, options?: { hiddenLayers?: string[] }): Promise<void>; close(): Promise<void> }
declare const ModernoPlanEditor: { openFile(file: Blob, options: { pdfjs: unknown }): Promise<Reader> }
declare const ModernoCadViewer: { open(file: Blob): Promise<Reader> }
const pdfRoot = '/brand/document-pdf/'
const asset = pdfRoot + 'pdf.js'
let pdfEngine: Promise<unknown> | undefined
function pdfReader() {
  return pdfEngine ??= import(asset).then(pdf => {
    pdf.GlobalWorkerOptions.workerSrc = pdfRoot + 'pdf.worker.js'
    return {
      getDocument: (options: object) => {
        const loading = pdf.getDocument({
          ...options,
          cMapUrl: pdfRoot + 'cmaps/', cMapPacked: true,
          standardFontDataUrl: pdfRoot + 'standard_fonts/',
          wasmUrl: pdfRoot + 'wasm/', useSystemFonts: true,
        })
        return { promise: loading.promise.then(doc => ({
          numPages: doc.numPages,
          getPage: doc.getPage.bind(doc),
          destroy: () => loading.destroy(),
        })).catch(async error => {
          await loading.destroy().catch(() => {})
          throw error
        }) }
      },
    }
  }).catch(error => {
    pdfEngine = undefined
    throw error
  })
}

export async function openPlan(plan: Plan): Promise<Reader> {
  const source = plan.file ?? await fetch('/brand/vista-proyecto/example.pdf').then(response => {
    if (!response.ok) throw new Error('No se pudo leer el plano de ejemplo.')
    return response.blob()
  })
  if (plan.format === 'DXF') return ModernoCadViewer.open(source)
  return ModernoPlanEditor.openFile(new Blob([source], { type: 'application/pdf' }), { pdfjs: await pdfReader() })
}

export async function validatePlan(file: File, floor: string): Promise<Plan> {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension !== 'pdf' && extension !== 'dxf') throw new Error('Usa un PDF o un DXF ASCII 2D.')
  const record: Plan = { id: crypto.randomUUID(), file, name: file.name, floor, revision: 'R01', format: extension === 'pdf' ? 'PDF' : 'DXF' }
  const reader = await openPlan(record)
  try {
    await reader.render(1, document.createElement('canvas'))
  } finally {
    await reader.close()
  }
  return record
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
