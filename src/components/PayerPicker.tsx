import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Payer } from '@/lib/types'

const OPTIONS: [Payer, string][] = [['groom', '신랑'], ['bride', '신부'], ['both', '같이(반반)']]

/** 낸 사람 고르기: 신랑 / 신부 / 같이(반반). 값이 없으면 '같이' */
export function PayerPicker({ value, onChange, label = '낸 사람' }: { value?: Payer; onChange: (v: Payer) => void; label?: string }) {
  const cur = value ?? 'both'
  return (
    <div className="grid gap-2">
      <span className="text-sm font-semibold text-foreground/80">{label}</span>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-1 rounded-md border bg-muted/60 p-1">
        {OPTIONS.map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={cur === v} onClick={() => onChange(v)}
            className={cn('flex h-10 items-center justify-center gap-1 rounded-[8px] text-[15px] font-semibold transition-colors duration-150',
              cur === v ? 'bg-card text-foreground shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground')}>
            {cur === v && <Check className="size-4" aria-hidden />}{l}
          </button>
        ))}
      </div>
    </div>
  )
}
