import { useRef, useState } from 'react'
import { ArrowLeftIcon } from 'lucide-react'
import { Button } from '../vendor/reui/button'
import { Spinner } from '../vendor/reui/spinner'
import type { NativeSnapshot } from './model'

type TrialBridge = {
  open(snapshot: NativeSnapshot, tab: string, roomId: number | undefined, change: (snapshot: NativeSnapshot) => void): void
  leave(): NativeSnapshot | { blocked: true } | null
  hasPendingEdit(): boolean
}

type TrialWindow = Window & { ModernoTrialNative?: TrialBridge }

export function nativeEditorIsOpen(frame: HTMLIFrameElement | null) {
  return Boolean((frame?.contentWindow as TrialWindow | undefined)?.ModernoTrialNative?.hasPendingEdit?.())
}

export function NativePane({ title, tab, data, roomId, onEdit, onClose }: {
  title: string; tab: string; data: NativeSnapshot; roomId?: number
  onEdit: (snapshot: NativeSnapshot) => Promise<boolean>
  onClose: () => void
}) {
  const iframe = useRef<HTMLIFrameElement>(null)
  const pending = useRef<Promise<boolean>>(Promise.resolve(true))
  const failed = useRef<NativeSnapshot>(null)
  const [ready, setReady] = useState(false)
  const [closing, setClosing] = useState(false)
  const [error, setError] = useState('')
  const bridge = () => (iframe.current?.contentWindow as TrialWindow | undefined)?.ModernoTrialNative

  function save(snapshot: NativeSnapshot) {
    pending.current = pending.current.then(async () => {
      const completed = await onEdit(snapshot)
      failed.current = completed ? null : snapshot
      return completed
    })
    return pending.current
  }
  async function close() {
    if (closing) return
    setClosing(true)
    const last = bridge()?.leave()
    if (last && 'blocked' in last) {
      setError('Guarda o cierra la ventana de edición antes de volver al plano.')
      setClosing(false)
      return
    }
    if (last) void save(last)
    if (!await pending.current && failed.current && !await save(failed.current)) {
      setError('No se pudo guardar la edición. Vuelve a intentarlo.')
      setClosing(false)
      return
    }
    onClose()
  }
  return <section className="pv-native bg-background" aria-label={title}>
    <header className="flex items-center justify-between gap-2 border-b px-3 py-2">
      <Button size="sm" variant="outline" type="button" onClick={close} disabled={closing}><ArrowLeftIcon /> Volver al plano</Button>
      <h2 className="text-sm font-medium">{title}</h2>
    </header>
    {error && <p role="alert" className="text-destructive px-3 py-2">{error}</p>}
    {!ready && !error && <p role="status" className="flex items-center gap-2 p-3 text-sm"><Spinner /> Abriendo {title.toLocaleLowerCase('es')}…</p>}
    <iframe ref={iframe} title={title} src="/brand/vista-proyecto/native.html?v=6" className="pv-native-frame" referrerPolicy="no-referrer"
      sandbox="allow-scripts allow-same-origin allow-modals allow-downloads"
      onLoad={() => {
        const api = bridge()
        if (!api) { setError('No se pudo abrir la vista en el entorno de pruebas.'); return }
        try {
          api.open(data, tab, roomId, snapshot => { void save(snapshot) })
          setReady(true)
        } catch { setError('No se pudo abrir este apartado del proyecto de prueba.') }
      }} />
  </section>
}
