import { useId, useMemo, useRef, useState } from "react"
import { AlertCircleIcon, DownloadIcon, MinusIcon, PlusIcon } from "lucide-react"
import { FileUploadCompact } from "./file-upload-compact"
import { RelaySheet } from "./licensed/relay-sheet"
import { SaveFailureAlert } from "./save-failure-alert"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./vendor/reui/accordion"
import { Alert, AlertDescription } from "./vendor/reui/alert"
import { Badge } from "./vendor/reui/badge"
import { Button } from "./vendor/reui/button"
import { Checkbox } from "./vendor/reui/checkbox"
import { Field, FieldLabel } from "./vendor/reui/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./vendor/reui/select"
import { Spinner } from "./vendor/reui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./vendor/reui/tabs"

export type WorkImportChapter = { name: string; color?: string; items: { t: string; description?: string }[] }
export type WorkImportTemplate = { id: string; name: string; description?: string; chapters: WorkImportChapter[] }
type Match = "new" | "existing" | "duplicate"
export type WorkImportPreview = { chapters: number; works: number; duplicates: number; matches: { status: Match; items: Match[] }[] }

type Props = {
  container: HTMLElement
  catalog: WorkImportTemplate[]
  templates: WorkImportTemplate[]
  parseCsv: (file: File) => Promise<WorkImportChapter[]>
  preview: (chapters: WorkImportChapter[]) => WorkImportPreview
  onImport: (chapters: WorkImportChapter[]) => Promise<void>
  onClose: () => void
}

type Source = "catalog" | "saved" | "csv"
type Selection = Map<number, Set<number>>
const sources = [
  { value: "catalog", label: "Plantillas de Moderno" },
  { value: "saved", label: "Mis plantillas" },
  { value: "csv", label: "Importar CSV" },
] as const
const emptyChapters: WorkImportChapter[] = []
const emptySelection: Selection = new Map()
const emptyPreview: WorkImportPreview = { chapters: 0, works: 0, duplicates: 0, matches: [] }
const sampleCsv = [
  "\uFEFFCapítulo,Trabajo",
  'Mobiliario de cocina,"Confirmar distribución, módulos y posición de los aparatos"',
  'Mobiliario de cocina,"Montar y nivelar muebles altos, bajos y columnas"',
  "Encimeras y frentes de cocina,Tomar plantillas con el mobiliario colocado",
  "Encimeras y frentes de cocina,Comprobar cortes para fregadero y placa",
  "",
].join("\r\n")

function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`
}

function selectAll(chapters: WorkImportChapter[]): Selection {
  return new Map(chapters.map((chapter, index) => [index, new Set(chapter.items.map((_, workIndex) => workIndex))]))
}

function inspect(chapters: WorkImportChapter[], preview: Props["preview"]) {
  if (!Array.isArray(chapters)) return { result: emptyPreview, error: "No se pudo leer la plantilla." }
  if (!chapters.length) return { result: emptyPreview, error: "" }
  try {
    return { result: preview(chapters), error: "" }
  } catch (cause) {
    return {
      result: emptyPreview,
      error: cause instanceof Error && cause.message ? cause.message : "No se pudo preparar esta importación.",
    }
  }
}

function MatchBadge({ match, selected }: { match?: Match; selected: boolean }) {
  if (!match) return null
  if (match === "new") return selected ? <Badge variant="secondary" size="sm">Se añadirá</Badge> : null
  return <Badge variant="outline" size="sm">{match === "existing" ? "Ya existe" : "Duplicado"}</Badge>
}

function ImportSelection({ chapters, selection, matches, onChange, onlyChapters, onOnlyChapters, disabled }: {
  chapters: WorkImportChapter[]
  selection: Selection
  matches: WorkImportPreview["matches"]
  onChange: (selection: Selection) => void
  onlyChapters: boolean
  onOnlyChapters: (value: boolean) => void
  disabled: boolean
}) {
  const allId = useId()
  const everyChapter = selection.size === chapters.length &&
    (onlyChapters || chapters.every((chapter, index) => selection.get(index)?.size === chapter.items.length))

  function toggleChapter(index: number) {
    const chapter = chapters[index]
    const next = new Map(selection)
    if (onlyChapters ? selection.has(index) : selection.get(index)?.size === chapter.items.length) next.delete(index)
    else next.set(index, new Set(chapter.items.map((_, workIndex) => workIndex)))
    onChange(next)
  }

  function toggleWork(chapterIndex: number, workIndex: number) {
    const next = new Map(selection)
    const works = new Set(next.get(chapterIndex))
    if (works.has(workIndex)) works.delete(workIndex)
    else works.add(workIndex)
    if (works.size) next.set(chapterIndex, works)
    else next.delete(chapterIndex)
    onChange(next)
  }

  return <section aria-label="Capítulos y trabajos para importar" className="space-y-3">
    {/* ReUI Checkbox 16, selección jerárquica con estado intermedio. */}
    <div className="space-y-3">
      <Field orientation="horizontal">
        <Checkbox id={allId} disabled={disabled} checked={everyChapter}
          indeterminate={!everyChapter && selection.size > 0}
          onCheckedChange={() => {
            if (everyChapter) onChange(new Map())
            else {
              const next = selectAll(chapters)
              if (onlyChapters) selection.forEach((works, index) => next.set(index, works))
              onChange(next)
            }
          }} />
        <FieldLabel htmlFor={allId} className="font-semibold">Seleccionar todos los capítulos</FieldLabel>
      </Field>
      <Field orientation="horizontal">
        <Checkbox id={allId + "-chapters"} disabled={disabled} checked={onlyChapters} onCheckedChange={onOnlyChapters} />
        <FieldLabel htmlFor={allId + "-chapters"}>Solo capítulos</FieldLabel>
      </Field>
    </div>
    {/* ReUI Accordion 2, con controles de selección separados del botón de expansión. */}
    <Accordion multiple>
      {chapters.map((chapter, index) => {
        const selected = selection.get(index)
        const checked = Boolean(selected && (onlyChapters || selected.size === chapter.items.length))
        return <AccordionItem key={index} value={String(index)}>
          <div className="flex items-center gap-3">
            <Checkbox disabled={disabled} checked={checked} indeterminate={Boolean(selected && !checked)}
              aria-label={`Seleccionar ${chapter.name}`} onCheckedChange={() => toggleChapter(index)} />
            <div className="min-w-0 flex-1">
              <AccordionTrigger aria-label={chapter.name} disabled={onlyChapters}
                className="gap-2 hover:no-underline [&>.lucide-chevron-down]:hidden [&>.lucide-chevron-up]:hidden">
                <span className="wrap-anywhere">{chapter.name}</span>
                <MatchBadge match={matches[index]?.status} selected={Boolean(selected)} />
                <PlusIcon aria-hidden="true" className="text-muted-foreground ml-auto size-3.5 shrink-0 transition-transform duration-200 group-aria-expanded/accordion-trigger:hidden" />
                <MinusIcon aria-hidden="true" className="text-muted-foreground ml-auto hidden size-3.5 shrink-0 transition-transform duration-200 group-aria-expanded/accordion-trigger:inline" />
              </AccordionTrigger>
            </div>
          </div>
          {!onlyChapters && <AccordionContent>
            <div className="ms-7 flex flex-col gap-3">
              {chapter.items.length ? chapter.items.map((work, workIndex) => {
                const id = `${allId}-${index}-${workIndex}`
                return <Field key={workIndex} orientation="horizontal" className="items-start">
                  <Checkbox id={id} disabled={disabled} checked={Boolean(selected?.has(workIndex))}
                    aria-label={`Seleccionar ${work.t}`} onCheckedChange={() => toggleWork(index, workIndex)} />
                  <FieldLabel htmlFor={id} className="min-w-0 wrap-anywhere text-sm">{work.t}</FieldLabel>
                  <MatchBadge match={matches[index]?.items[workIndex]} selected={Boolean(selected?.has(workIndex))} />
                </Field>
              }) : <p className="text-muted-foreground">Capítulo sin trabajos.</p>}
            </div>
          </AccordionContent>}
        </AccordionItem>
      })}
    </Accordion>
  </section>
}

export function ProjectWorkImport({ container, catalog, templates, parseCsv, preview, onImport, onClose }: Props) {
  const formId = useId()
  const [source, setSource] = useState<Source>("catalog")
  const [templateIds, setTemplateIds] = useState<Record<Exclude<Source, "csv">, string>>({ catalog: "", saved: "" })
  const [selections, setSelections] = useState<Record<string, Selection>>({})
  const [chapterModes, setChapterModes] = useState<Record<string, boolean>>({})
  const [csv, setCsv] = useState<{ fileName: string; chapters: WorkImportChapter[] }>()
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const request = useRef(0)
  const committing = useRef(false)
  const options = source === "catalog" ? catalog : templates
  const template = source === "csv" ? undefined : options.find(option => option.id === templateIds[source])
  const sourceChapters = (source === "csv" ? csv?.chapters : template?.chapters) ?? emptyChapters
  const full = useMemo(() => inspect(sourceChapters, preview), [sourceChapters, preview])
  const chapters = full.error ? emptyChapters : sourceChapters
  const selectionKey = source === "csv" ? "csv" : `${source}:${template?.id ?? ""}`
  const selection = selections[selectionKey] ?? emptySelection
  const onlyChapters = chapterModes[selectionKey] ?? false
  const selected = useMemo(() => chapters.flatMap((chapter, index) => {
    const works = selection.get(index)
    if (!works) return []
    return [{ ...chapter, items: onlyChapters ? [] : chapter.items.filter((_, workIndex) => works.has(workIndex)) }]
  }), [chapters, selection, onlyChapters])
  const { result, error: selectedError } = useMemo(() => inspect(selected, preview), [selected, preview])
  const matches = useMemo(() => {
    let selectedChapter = 0
    return full.result.matches.map((match, index) => {
      const works = selection.get(index)
      if (!works) return match
      const picked = result.matches[selectedChapter++]
      if (!picked) return match
      let selectedWork = 0
      return {
        status: picked.status,
        items: match.items.map((status, workIndex) => !onlyChapters && works.has(workIndex) ? picked.items[selectedWork++] : status),
      }
    })
  }, [full, result, selection, onlyChapters])
  const previewError = full.error || selectedError
  const importCounts = [
    result.chapters ? countLabel(result.chapters, "capítulo", "capítulos") : "",
    result.works ? countLabel(result.works, "trabajo", "trabajos") : "",
  ].filter(Boolean).join(" y ")
  const disabled = busy || Boolean(previewError) || (source === "csv" && reading) || (!result.chapters && !result.works)

  function updateSelection(next: Selection) {
    setSelections(previous => ({ ...previous, [selectionKey]: next }))
    setError("")
  }

  async function read(file?: File) {
    const ticket = ++request.current
    setCsv(undefined)
    setSelections(previous => ({ ...previous, csv: new Map() }))
    setChapterModes(previous => ({ ...previous, csv: false }))
    setFileError("")
    setError("")
    setReading(Boolean(file))
    if (!file) return
    try {
      if (!/\.csv$/i.test(file.name)) throw Error("Selecciona un archivo CSV.")
      const imported = await parseCsv(file)
      if (!imported.length) throw Error("No se encontraron capítulos. Comprueba las columnas Capítulo y Trabajo.")
      if (ticket === request.current) setCsv({ fileName: file.name, chapters: imported })
    } catch (cause) {
      if (ticket === request.current) setFileError(cause instanceof Error && cause.message ? cause.message : "No se pudo leer el archivo CSV.")
    } finally {
      if (ticket === request.current) setReading(false)
    }
  }

  function close() {
    if (committing.current) return
    ++request.current
    onClose()
  }

  async function submit() {
    if (disabled || committing.current) return
    committing.current = true
    setBusy(true)
    setError("")
    try {
      await onImport(selected)
      onClose()
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : "No se pudieron importar los capítulos.")
    } finally {
      committing.current = false
      setBusy(false)
    }
  }

  return <RelaySheet container={container} title="Importar capítulos" formId={formId} fullScreenMobile
    description="Elige los capítulos y trabajos que quieres añadir a esta obra."
    busy={busy} disabled={disabled} onClose={close} onSubmit={() => void submit()}
    footer={<>
      <p className="text-muted-foreground col-span-2 text-sm" role="status" aria-live="polite">
        {countLabel(result.chapters, "capítulo nuevo", "capítulos nuevos")} · {countLabel(result.works, "trabajo nuevo", "trabajos nuevos")} · {countLabel(result.duplicates, "duplicado", "duplicados")}
      </p>
      <Button type="button" variant="outline" className="col-span-2 sm:col-span-1" onClick={close} disabled={busy}>Cancelar</Button>
      <Button type="submit" form={formId} className="col-span-2 h-auto min-h-8 whitespace-normal py-2 sm:col-span-1" disabled={disabled}>
        {busy && <Spinner aria-hidden="true" />}Importar {importCounts || "capítulos"}
      </Button>
    </>}>
    <Tabs value={source} onValueChange={value => {
      if (value !== "catalog" && value !== "saved" && value !== "csv") return
      setSource(value)
      setError("")
    }}>
      <TabsList aria-label="Origen de los capítulos" variant="line" className="w-full">
        {sources.map(tab => <TabsTrigger key={tab.value} value={tab.value} disabled={busy}>{tab.label}</TabsTrigger>)}
      </TabsList>
      {sources.map(tab => <TabsContent key={tab.value} value={tab.value} keepMounted={tab.value === "csv"} className="space-y-4">
        {tab.value === "csv" ? <>
          <Button type="button" variant="outline" size="sm" nativeButton={false}
            render={<a href={`data:text/csv;charset=utf-8,${encodeURIComponent(sampleCsv)}`} download="capitulos-obra-ejemplo.csv" />}>
            <DownloadIcon data-icon="inline-start" aria-hidden="true" />Descargar CSV de ejemplo
          </Button>
          <FileUploadCompact accept=".csv,text/csv" multiple={false} maxFiles={1} maxSize={2 * 1024 * 1024}
            disabled={busy} buttonLabel="Elegir archivo CSV" emptyLabel="También puedes arrastrar el CSV aquí."
            errorTitle="No se pudo seleccionar el archivo" showCount={false}
            onFilesChange={files => void read(files[0]?.file instanceof File ? files[0].file : undefined)} />
          {reading && <p className="text-muted-foreground flex items-center gap-2 text-sm" role="status"><Spinner aria-hidden="true" />Leyendo el archivo…</p>}
          {fileError && <Alert variant="destructive" role="alert">
            <AlertCircleIcon aria-hidden="true" /><AlertDescription>{fileError}</AlertDescription>
          </Alert>}
          {csv && <p className="text-muted-foreground wrap-anywhere text-sm">{csv.fileName}</p>}
        </> : tab.value === source && (options.length ? <Field>
          <FieldLabel htmlFor={formId + "-template"}>Elegir plantilla</FieldLabel>
          <Select value={template?.id ?? null} items={options.map(option => ({ value: option.id, label: option.name }))}
            disabled={busy} onValueChange={value => {
              if (!value) return
              setTemplateIds(previous => ({ ...previous, [tab.value]: value }))
              setError("")
            }}>
            <SelectTrigger id={formId + "-template"} className="w-full">
              <SelectValue placeholder="Seleccionar plantilla" />
            </SelectTrigger>
            <SelectContent container={container} alignItemWithTrigger={false}>
              {options.map(option => <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {template && !full.error && <p className="text-muted-foreground text-sm">
            {template.description && <>{template.description}<br /></>}
            {countLabel(chapters.length, "capítulo", "capítulos")} · {countLabel(chapters.reduce((sum, chapter) => sum + chapter.items.length, 0), "trabajo", "trabajos")}
          </p>}
        </Field> : <p className="text-muted-foreground text-sm">Aún no tienes plantillas guardadas.</p>)}
        {tab.value === source && <>
          {previewError && <Alert variant="destructive" role="alert">
            <AlertCircleIcon aria-hidden="true" /><AlertDescription>{previewError}</AlertDescription>
          </Alert>}
          {chapters.length > 0 && <section className="space-y-3" aria-labelledby={formId + "-preview"}>
            <h3 id={formId + "-preview"} className="text-sm font-semibold">Vista previa de la importación</h3>
            <ImportSelection key={selectionKey} chapters={chapters} selection={selection} matches={matches}
              onChange={updateSelection} onlyChapters={onlyChapters} onOnlyChapters={value => {
                setChapterModes(previous => ({ ...previous, [selectionKey]: value }))
                setError("")
              }} disabled={busy} />
          </section>}
        </>}
      </TabsContent>)}
    </Tabs>
    {error && <SaveFailureAlert detail={error} retry={() => void submit()} retrying={busy} />}
  </RelaySheet>
}
