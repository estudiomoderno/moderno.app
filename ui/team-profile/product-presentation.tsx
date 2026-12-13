import { useEffect, useRef, useState } from "react"
import { ImageIcon } from "lucide-react"
import { Button } from "./vendor/reui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./vendor/reui/select"

export type LoadProductImage = (image: HTMLImageElement, source: string) => Promise<void>

export function ProductImage({ source, loadImage, grid = true }: {
  source: string; loadImage: LoadProductImage; grid?: boolean;
}) {
  const image = useRef<HTMLImageElement>(null)
  const [result, setResult] = useState<"loading" | "ready" | "failed">("loading")
  useEffect(() => {
    const node = image.current
    if (!node?.parentElement || !source) return
    let active = true
    const load = () => {
      observer?.disconnect()
      void loadImage(node, source).then(
        () => { if (active) setResult("ready") },
        () => { if (active) setResult("failed") },
      )
    }
    const observer = typeof IntersectionObserver === "function" ? new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) load()
    }, { rootMargin: "300px" }) : null
    if (observer) observer.observe(node.parentElement)
    else load()
    return () => { active = false; observer?.disconnect() }
  }, [source, loadImage])

  return <>
    {source && <img ref={image} alt="" draggable={false} decoding="async" hidden={result !== "ready"}
      className={grid
        ? "absolute inset-0 size-full object-cover transition-transform duration-500 ease-out motion-safe:group-hover/media:scale-105 motion-reduce:transition-none"
        : "absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover/row:scale-105"}
    />}
    {(!source || result === "failed") && <span className="text-muted-foreground absolute inset-0 grid place-items-center" role="img"
      aria-label={source ? "Imagen no disponible" : "Sin imagen"}><ImageIcon className="size-5" aria-hidden="true" /></span>}
  </>
}

export function ProductSupplier({ name, compact = false }: { name: string; compact?: boolean }) {
  return name ? <p className={compact
    ? "text-muted-foreground text-xs font-medium break-words"
    : "text-muted-foreground text-xs font-medium tracking-wide uppercase break-words"}>{name}</p> : null
}

export function ProductName({ name, onOpen }: { name: string; onOpen?: () => void }) {
  return onOpen ? <Button type="button" variant="link" onClick={onOpen}
    className="hover:text-primary h-auto w-fit max-w-full p-0 text-left text-[length:inherit] font-[inherit] whitespace-normal break-words underline-offset-2 transition-colors hover:underline">
    {name}
  </Button> : name
}

export function ProductFilterSelect({ label, all = "Todos", options, value, onValue, container }: {
  label: string; all?: string; options: { id: string; label: string }[];
  value: string; onValue: (value: string) => void; container: HTMLElement;
}) {
  const items = [{ id: "", label: all }, ...options]
  return <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">{label}
    <Select value={value} onValueChange={next => onValue(next ?? "")}>
      <SelectTrigger aria-label={label} className="w-full"><SelectValue>{items.find(item => item.id === value)?.label ?? all}</SelectValue></SelectTrigger>
      <SelectContent alignItemWithTrigger={false} container={container}>{items.map(item => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent>
    </Select>
  </label>
}
