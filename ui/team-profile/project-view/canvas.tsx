import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Button } from '../vendor/reui/button'
import { Spinner } from '../vendor/reui/spinner'
import { openPlan, type CadLayer } from './plan'
import { fullArea, type Anchor, type Area, type Plan } from './model'

export type Camera = { x: number; y: number; zoom: number }
export const fitCamera = { x: .5, y: .5, zoom: 1 }
export type Tool = 'select' | 'pan' | 'place' | 'crop'
export type Marker = { key: string; label: string; icon: string; anchor: Anchor; group?: string }
type Point = Pick<Anchor, 'x' | 'y'>

export function PlanCanvas({ plan, page, camera, tool, markers, selected, mobile, area, grid, baseVisible, baseLocked, cadHidden, onCamera, onPages, onMarker, onPlace, onCrop, onCadLayers }: {
  plan: Plan; page: number; camera: Camera; tool: Tool; markers: Marker[]; selected?: string; mobile: boolean
  area?: Area; grid?: boolean; baseVisible?: boolean; baseLocked?: boolean; cadHidden: string[]
  onCamera: (value: Camera) => void; onPages: (value: number) => void; onMarker: (key: string) => void; onPlace: (anchor: Anchor) => void; onCrop: (area: Area) => void; onCadLayers: (layers: CadLayer[]) => void
}) {
  const stage = useRef<HTMLDivElement>(null)
  const target = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; camera: Camera } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [bounds, setBounds] = useState({ width: 0, height: 0 })
  const [reader, setReader] = useState<Awaited<ReturnType<typeof openPlan>>>()
  const [raster, setRaster] = useState<{ page: number; width: number; height: number }>()
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const [corner, setCorner] = useState<Point>()
  const sourceArea = tool === 'crop' ? fullArea : area ?? fullArea
  const layerKey = JSON.stringify(cadHidden)
  useEffect(() => { setCorner(undefined) }, [tool, plan.id, page])

  useEffect(() => {
    const node = stage.current!
    const observer = new ResizeObserver(([entry]) => setBounds({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    let current = true
    let opened: Awaited<ReturnType<typeof openPlan>> | undefined
    setReader(undefined)
    setRaster(undefined)
    setError('')
    onCadLayers([])
    openPlan(plan).then(result => {
      if (!current) return result.close()
      opened = result
      onPages(result.pages)
      onCadLayers(result.metadata?.layers ?? [])
      setReader(result)
    }).catch(cause => {
      if (current) setError(cause.message || 'No se pudo abrir el documento.')
    })
    return () => { current = false; void opened?.close().catch(() => {}) }
  }, [plan.id, attempt])

  useEffect(() => {
    if (!reader || page > reader.pages) return
    let current = true
    setRaster(undefined)
    setError('')
    const canvas = document.createElement('canvas')
    reader.render(page, canvas, { hiddenLayers: cadHidden }).then(() => {
      if (!current) return
      target.current?.replaceChildren(canvas)
      setRaster({ page, width: canvas.width, height: canvas.height })
    }).catch(cause => {
      if (current) setError(cause.message || 'No se pudo dibujar la página.')
    })
    return () => { current = false }
  }, [reader, page, attempt, layerKey])

  const ready = raster?.page === page && !error && bounds.width > 0 && bounds.height > 0
  const padding = mobile ? 18 : 36
  const fit = raster ? Math.max(.001, Math.min((bounds.width - padding) / (raster.width * sourceArea.width), (bounds.height - padding) / (raster.height * sourceArea.height))) : 1
  const width = (raster?.width || 1) * fit * camera.zoom
  const height = (raster?.height || 1) * fit * camera.zoom
  const left = bounds.width / 2 - (camera.x + sourceArea.x + sourceArea.width / 2 - .5) * width
  const top = bounds.height / 2 - (camera.y + sourceArea.y + sourceArea.height / 2 - .5) * height
  const within = ({ x, y }: Point) => x >= sourceArea.x && y >= sourceArea.y && x <= sourceArea.x + sourceArea.width && y <= sourceArea.y + sourceArea.height

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!ready || event.button !== 0 || !event.isPrimary) return
    if (tool === 'place' || tool === 'crop') {
      const area = target.current!.getBoundingClientRect()
      const x = (event.clientX - area.left) / area.width
      const y = (event.clientY - area.top) / area.height
      if (!within({ x, y })) return
      if (tool === 'place') onPlace({ documentId: plan.id, page, x, y })
      else if (!corner) setCorner({ x, y })
      else {
        const w = Math.abs(x - corner.x)
        const h = Math.abs(y - corner.y)
        if (w >= .04 && h >= .04) onCrop({ x: Math.min(x, corner.x), y: Math.min(y, corner.y), width: w, height: h })
        setCorner(undefined)
      }
      return
    }
    if (tool !== 'pan' && (baseLocked || event.pointerType !== 'touch')) return
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, camera }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (!active || active.id !== event.pointerId) return
    const limit = (value: number) => Math.min(1.2, Math.max(-.2, value))
    onCamera({
      ...active.camera,
      x: limit(active.camera.x - (event.clientX - active.x) / width),
      y: limit(active.camera.y - (event.clientY - active.y) / height),
    })
  }
  function stop(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    setDragging(false)
  }

  return (
    <div ref={stage} className="pv-stage" data-tool={tool} data-dragging={dragging} data-grid={grid}
      aria-label="Lienzo del plano" aria-busy={!ready && !error}
      onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}>
      <div className="pv-paper" hidden={!ready} style={{ width, height, left, top }}>
        <div ref={target} className="size-full" aria-label="Página del documento" data-base-visible={baseVisible}
          style={{ clipPath: 'inset(' + [sourceArea.y, 1 - sourceArea.x - sourceArea.width, 1 - sourceArea.y - sourceArea.height, sourceArea.x].map(amount => Math.max(0, amount * 100) + '%').join(' ') + ')' }} />
        {corner && <span className="pv-crop-corner" style={{ left: corner.x * 100 + '%', top: corner.y * 100 + '%' }} />}
        {ready && markers.filter(marker => marker.anchor.documentId === plan.id && marker.anchor.page === page && within(marker.anchor)).map(marker =>
          <Button key={marker.key} type="button" className="pv-marker" size="icon-sm"
            variant={selected === marker.key || selected === marker.group ? 'default' : 'outline'} aria-pressed={selected === marker.key || selected === marker.group}
            aria-label={marker.label} title={marker.label} style={{ left: marker.anchor.x * 100 + '%', top: marker.anchor.y * 100 + '%' }}
            onPointerDown={event => { if (tool === 'select') event.stopPropagation() }}
            onClick={() => { if (tool === 'select') onMarker(marker.key) }}>
            <img className="pv-icon pv-marker-icon" src={marker.icon} alt="" draggable={false} />
          </Button>
        )}
      </div>
      {!ready && <div className="absolute inset-0 grid place-items-center p-8 text-center">
        {error ? <div role="alert" className="bg-card grid gap-3 rounded-xl border p-4">
          <span>{error}</span><Button variant="outline" onClick={() => retry(value => value + 1)}>Reintentar</Button>
        </div> : <div role="status" className="text-muted-foreground flex items-center gap-2"><Spinner /> Cargando plano…</div>}
      </div>}
    </div>
  )
}
