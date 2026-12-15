import { Search } from 'lucide-react'
import { useId } from 'react'

import { clsxm } from './clsxm'
import { FIELD_CLASS_NAME } from './fieldClassName'

type SearchFieldProps = {
  label: string
  placeholder?: string
  value: string
  onChange: (value: string) => void
}

export function SearchField({ label, placeholder, value, onChange }: SearchFieldProps) {
  const id = useId()
  return (
    <div className="relative w-full max-w-sm">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search
        aria-hidden
        className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-text-subtle"
      />
      <input
        id={id}
        type="search"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={clsxm(
          FIELD_CLASS_NAME,
          'h-control w-full pl-8 pr-2.5 text-sm shadow-field-search',
        )}
      />
    </div>
  )
}
