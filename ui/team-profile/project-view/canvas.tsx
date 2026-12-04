import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Button } from '../vendor/reui/button'
import { Spinner } from '../vendor/reui/spinner'
import { openPlan } from './plan'
import type { Anchor, Plan } from './model'

export type Camera = { x: number; y: number; zoom: number }
export const fitCamera = { x: .5, y: .5, zoom: 1 }
export type Tool = 'select' | 'pan' | 'place'
export type Marker = { key: string; label: string; icon: string; anchor: Anchor }

export function PlanCanvas({ plan, page, camera, tool, markers, selected, mobile, onCamera, onPages, onMarker, onPlace }: {
  plan: Plan; page: number; camera: Camera; tool: Tool; markers: Marker[]; selected?: string; mobile: boolean
  onCamera: (value: Camera) => void; onPages: (value: number) => void; onMarker: (key: string) => void; onPlace: (anchor: Anchor) => void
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
    openPlan(plan).then(result => {
      if (!current) return result.close()
      opened = result
      onPages(result.pages)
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
    reader.render(page, canvas).then(() => {
      if (!current) return
      target.current?.replaceChildren(canvas)
      setRaster({ page, width: canvas.width, height: canvas.height })
    }).catch(cause => {
      if (current) setError(cause.message || 'No se pudo dibujar la página.')
    })
    return () => { current = false }
  }, [reader, page, attempt])

  const ready = raster?.page === page && !error && bounds.width > 0 && bounds.height > 0
  const padding = mobile ? 36 : 88
  const fit = raster ? Math.max(.001, Math.min((bounds.width - padding) / raster.width, (bounds.height - padding) / raster.height)) : 1
  const width = (raster?.width || 1) * fit * camera.zoom
  const height = (raster?.height || 1) * fit * camera.zoom
  const left = bounds.width / 2 - camera.x * width
  const top = bounds.height / 2 - camera.y * height

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!ready || event.button !== 0 || !event.isPrimary) return
    if (tool === 'place') {
      const area = target.current!.getBoundingClientRect()
      const x = (event.clientX - area.left) / area.width
      const y = (event.clientY - area.top) / area.height
      if (x >= 0 && x <= 1 && y >= 0 && y <= 1) onPlace({ documentId: plan.id, page, x, y })
      return
    }
    if (tool !== 'pan' && event.pointerType !== 'touch') return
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
    <div ref={stage} className="pv-stage" data-tool={tool} data-dragging={dragging}
      aria-label="Lienzo del plano" aria-busy={!ready && !error}
      onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}>
      <div className="pv-paper" hidden={!ready} style={{ width, height, left, top }}>
        <div ref={target} className="size-full" aria-label="Página del documento" />
        {ready && markers.filter(marker => marker.anchor.documentId === plan.id && marker.anchor.page === page).map(marker =>
          <Button key={marker.key} type="button" className="pv-marker" size="icon-sm"
            variant={selected === marker.key ? 'default' : 'outline'} aria-pressed={selected === marker.key}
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
