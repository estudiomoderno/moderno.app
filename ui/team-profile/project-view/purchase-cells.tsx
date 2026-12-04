/* ReUI Pro data-grid-editing-2/columns.tsx · editable cell controls. */
import { useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react"
import { cn } from "cn"
import { Input } from "../vendor/reui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "../vendor/reui/select"

export function EditableTrigger({
  ariaLabel,
  onStart,
  className,
  children,
}: {
  ariaLabel: string
  onStart: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onStart}
      className={cn(
        "hover:bg-muted/60 focus-visible:ring-ring/60 -mx-1.5 flex h-8 w-[calc(100%+0.75rem)] items-center px-1.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset",
        className
      )}
    >
      {children}
    </button>
  )
}

function CellError({ message }: { message: string }) {
  return (
    <span
      role="alert"
      className="text-destructive absolute top-full left-0 z-20 mt-1 text-[11px] leading-none font-medium"
    >
      {message}
    </span>
  )
}

// ── Inline editors ──

export function TextCellEditor({
  initial,
  validate,
  onCommit,
  onCancel,
  ariaLabel,
}: {
  initial: string
  validate: (value: string) => string | null
  onCommit: (value: string) => void
  onCancel: () => void
  ariaLabel: string
}) {
  const [draft, setDraft] = useState(initial)
  const error = validate(draft)

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault()
      if (!error) onCommit(draft.trim())
    } else if (event.key === "Escape") {
      event.preventDefault()
      onCancel()
    }
  }

  return (
    <div className="relative">
      <Input
        autoFocus
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => (error ? onCancel() : onCommit(draft.trim()))}
        aria-invalid={Boolean(error)}
        aria-label={ariaLabel}
        autoComplete="off"
        className={cn("h-8", error && "border-destructive")}
      />
      {error ? <CellError message={error} /> : null}
    </div>
  )
}

export function NumberCellEditor({
  initial,
  validate,
  onCommit,
  onCancel,
  ariaLabel,
}: {
  initial: string
  validate: (value: string) => string | null
  onCommit: (value: number) => void
  onCancel: () => void
  ariaLabel: string
}) {
  const [draft, setDraft] = useState(initial)
  const error = validate(draft)

  const commit = () => {
    if (!error) onCommit(Number(draft.trim()))
  }

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault()
      commit()
    } else if (event.key === "Escape") {
      event.preventDefault()
      onCancel()
    }
  }

  return (
    <div className="relative">
      <Input
        autoFocus
        inputMode="decimal"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => (error ? onCancel() : commit())}
        aria-invalid={Boolean(error)}
        aria-label={ariaLabel}
        autoComplete="off"
        className={cn(
          "h-8 text-right tabular-nums",
          error && "border-destructive"
        )}
      />
      {error ? <CellError message={error} /> : null}
    </div>
  )
}

export function SelectCellEditor({
  value,
  options,
  ariaLabel,
  onCommit,
  onCancel,
  renderOption,
}: {
  value: string
  options: readonly string[]
  ariaLabel: string
  onCommit: (value: string) => void
  onCancel: () => void
  /** Renders each option + the selected value (e.g. status badges); plain text when omitted. */
  renderOption?: (value: string) => ReactNode
}) {
  return (
    <Select
      defaultOpen
      value={value}
      onValueChange={(next) => {
        if (next) onCommit(next)
      }}
      onOpenChange={(open) => {
        if (!open) onCancel()
      }}
    >
      <SelectTrigger size="sm" aria-label={ariaLabel} className="h-8 w-full">
        {renderOption ? (
          <SelectValue>
            {(selected) =>
              typeof selected === "string" ? renderOption(selected) : null
            }
          </SelectValue>
        ) : (
          <SelectValue />
        )}
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {renderOption ? renderOption(option) : option}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
