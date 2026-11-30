"use client"

import { useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react"
import type { SortingState } from "@tanstack/react-table"
import { ArrowDownUpIcon } from "lucide-react"
import { Button } from "./vendor/reui/button"
import { Card, CardContent } from "./vendor/reui/card"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from "./calendar-ui/dropdown-menu"

const mobileWidth = "(max-width: 900px)"

function subscribe(callback: () => void) {
  const media = window.matchMedia(mobileWidth)
  media.addEventListener("change", callback)
  return () => media.removeEventListener("change", callback)
}

export function useFinanceMobile() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(mobileWidth).matches, () => false)
}

export function FinanceCardList<T>({ rows, page, emptyMessage, renderRow }: {
  rows: {id: string; original: T}[]
  page: number
  emptyMessage: string
  renderRow: (item: T) => ReactNode
}) {
  const list = useRef<HTMLUListElement>(null)
  const previous = useRef(page)
  useLayoutEffect(() => {
    if (previous.current === page) return
    previous.current = page
    list.current?.scrollIntoView({block: "start"})
    list.current?.focus({preventScroll: true})
  }, [page])
  if (!rows.length) return <p role="status" className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyMessage}</p>
  return <ul ref={list} data-finance-card-list tabIndex={-1} className="finance-card-list grid min-w-0 gap-2 p-2 outline-none">
    {rows.map(row => <li key={row.id} className="min-w-0">
      <Card data-finance-record={row.id} size="sm" className="gap-0 p-0">
        <CardContent className="flex min-w-0 flex-col gap-2 p-3">{renderRow(row.original)}</CardContent>
      </Card>
    </li>)}
  </ul>
}

export function FinanceSortMenu({ choices, sorting, onChange }: {
  choices: readonly (readonly [string, string])[]
  sorting: SortingState
  onChange: (value: SortingState) => void
}) {
  const active = sorting[0]
  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button type="button" variant="outline" aria-label="Ordenar" />}>
      <ArrowDownUpIcon aria-hidden="true" />Ordenar
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="max-w-[calc(100vw-1.5rem)]">
      <DropdownMenuRadioGroup value={active ? `${active.id}:${active.desc}` : ""} onValueChange={value => {
        const [id, desc] = value.split(":")
        onChange(id ? [{ id, desc: desc === "true" }] : [])
      }}>
        <DropdownMenuRadioItem closeOnClick value="">Sin ordenación</DropdownMenuRadioItem>
        {choices.flatMap(([id, label]) => [
          <DropdownMenuRadioItem closeOnClick key={id + ":false"} value={id + ":false"}>{label} · Ascendente</DropdownMenuRadioItem>,
          <DropdownMenuRadioItem closeOnClick key={id + ":true"} value={id + ":true"}>{label} · Descendente</DropdownMenuRadioItem>,
        ])}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
}
