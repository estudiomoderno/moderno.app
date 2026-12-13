import { useRef, useState } from 'react'
import { accountTeamLayouts } from './licensed/account-team-layouts'
import { InputGroup, InputGroupAddon, InputGroupInput } from './vendor/reui/input-group'
import { Select, SelectContent, SelectItem, SelectTrigger } from './vendor/reui/select'

type PhoneControls = {
  countryFor: (value: string, fallback: string) => string
  format: (value: string, country: string) => string
  changeCountry: (value: string, from: string, to: string) => string
}
type PhoneLibrary = { getCountries: () => string[]; getCountryCallingCode: (code: string) => string }
const globals = window as Window & { ModernoPhone?: PhoneControls; libphonenumber?: PhoneLibrary }

const { workspace } = accountTeamLayouts

export function SettingsPhoneField({ id, initial, busy, countryCodes, phoneCountry, container, onChange }: {
  id: string; initial: string; busy: boolean; countryCodes: Record<string, string>; phoneCountry?: string
  container?: HTMLElement; onChange: (value: string) => void
}) {
  const controls = globals.ModernoPhone
  const library = globals.libphonenumber
  const input = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState(initial)
  const [country, setCountry] = useState(controls?.countryFor(initial, countryCodes[phoneCountry || ''] || 'ES') || 'ES')
  const names = new Intl.DisplayNames(['es'], {type: 'region'})
  const labels = Object.fromEntries(Object.entries(countryCodes).map(([name, code]) => [code, name]))
  const options = library?.getCountries().map(code => ({ code, name: labels[code] || names.of(code) || code }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  const prefix = library ? '+' + library.getCountryCallingCode(country) : undefined
  const update = (next: string) => { setValue(next); onChange(next) }
  return <InputGroup className={workspace.inputGroup}>
    {controls && options && <InputGroupAddon align="inline-start">
      <Select value={country} items={options.map(option => ({ value: option.code, label: option.name }))} disabled={busy}
        onValueChange={next => {
          if (!next || next === country) return
          update(controls.changeCountry(value, country, next))
          setCountry(next)
        }}>
        <SelectTrigger aria-label="País y prefijo del teléfono" size="sm" className="border-0 shadow-none">
          <img alt="" src={'/phone-flags/' + country.toLowerCase() + '.svg'} className="w-4" />
        </SelectTrigger>
        <SelectContent container={container} align="start" alignItemWithTrigger={false} className="w-56">
          {options.map(option => <SelectItem key={option.code} value={option.code}>{option.name} (+{library?.getCountryCallingCode(option.code)})</SelectItem>)}
        </SelectContent>
      </Select>
    </InputGroupAddon>}
    <InputGroupInput ref={input} id={id} type="tel" inputMode="tel" autoComplete="tel" disabled={busy}
      value={value} placeholder={prefix} onChange={event => {
        const next = event.currentTarget.value
        const position = event.currentTarget.selectionStart ?? next.length
        const nextCountry = controls?.countryFor(next, country) || country
        const formatted = controls?.format(next, nextCountry) ?? next
        setCountry(nextCountry)
        update(formatted)
        if (position === next.length || formatted === next) return
        const digits = next.slice(0, position).replace(/\D/g, '').length
        let cursor = 0
        let seen = 0
        while (cursor < formatted.length && seen < digits) {
          if (/\d/.test(formatted[cursor])) seen++
          cursor++
        }
        requestAnimationFrame(() => { if (input.current?.matches(':focus')) input.current.setSelectionRange(cursor, cursor) })
      }} />
  </InputGroup>
}
