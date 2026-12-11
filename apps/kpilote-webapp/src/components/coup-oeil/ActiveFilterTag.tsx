import { X } from 'lucide-react'

export function ActiveFilterTag({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Retirer le filtre ${label}`}
      className="inline-flex items-center gap-1.5 rounded-full bg-primary-tinted px-3 py-1 font-medium text-primary first-letter:uppercase hover:underline"
    >
      {label}
      <X className="size-3.5" aria-hidden />
    </button>
  )
}
