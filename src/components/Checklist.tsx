import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { EntitySheet } from './EntitySheet'
import { TextInput } from './form'
import { checkText } from '../lib/validate'

export interface CheckRow { id: string; name: string; done: boolean; notes?: string }

/**
 * 직접 추가·고치기·지우기·체크하는 체크리스트(신혼집·신혼여행).
 * 줄을 누르면 이름·메모를 고치거나 지울 수 있고, 체크는 왼쪽 상자로 바로.
 */
export function Checklist({ items, onToggle, onSave, onDelete, onAdd, addLabel, withNotes }: {
  items: CheckRow[]
  onToggle: (id: string, done: boolean) => void
  onSave: (row: CheckRow) => void
  onDelete: (id: string) => void
  onAdd: (name: string) => void
  addLabel: string
  withNotes?: boolean
}) {
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<CheckRow | null>(null)
  const add = () => {
    const c = checkText(name, { required: true, max: 80, label: '항목' })
    if (c.error) { setErr(c.error); return }
    onAdd(c.value); setName(''); setErr('')
  }
  return (
    <div className="grid gap-2">
      <ul className="divide-y">
        {items.map((x) => (
          <li key={x.id} className="flex min-h-12 items-center gap-1">
            <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
              <Checkbox className="size-6" checked={x.done} aria-label={`${x.name} 완료`} onCheckedChange={(c) => onToggle(x.id, !!c)} />
            </label>
            <button type="button" onClick={() => setOpen(x)} className="group/ck flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 text-left">
              <span className="min-w-0">
                <span className={cn('block text-[15px] font-medium group-hover/ck:text-primary', x.done && 'text-muted-foreground line-through')}>{x.name}</span>
                {x.notes && <span className="block text-[13px] text-muted-foreground">{x.notes}</span>}
              </span>
              <span className="shrink-0 text-[13px] font-semibold text-muted-foreground group-hover/ck:text-primary">고치기</span>
            </button>
          </li>
        ))}
        {items.length === 0 && <li className="py-3 text-[15px] text-muted-foreground">항목이 없어요. 아래에서 추가하세요.</li>}
      </ul>
      <form className="flex items-start gap-2" onSubmit={(e) => { e.preventDefault(); add() }}>
        <div className="min-w-0 flex-1">
          <Input placeholder={addLabel} aria-label={addLabel} value={name} maxLength={100} aria-invalid={!!err || undefined} onChange={(e) => { setName(e.target.value); setErr('') }} />
          {err && <p role="alert" className="mt-1 text-sm font-medium text-destructive">{err}</p>}
        </div>
        <Button type="submit" variant="outline" className="shrink-0"><Plus className="size-5" />추가</Button>
      </form>
      {open && (
        <EntitySheet<CheckRow> asDialog open onOpenChange={(o) => !o && setOpen(null)} value={open} startInEdit view={null} title="항목 고치기"
          validate={(d) => [checkText(d.name, { required: true, max: 80, label: '항목' }).error].filter((e): e is string => !!e)}
          edit={(d, set) => <>
            <TextInput label="항목" required max={80} value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
            {withNotes && <TextInput label="메모" max={200} value={d.notes ?? ''} onChange={(v) => set((x) => ({ ...x, notes: v }))} />}
          </>}
          onSave={(d) => onSave({ ...d, name: checkText(d.name, { max: 80 }).value })}
          onDelete={() => onDelete(open.id)} deleteConfirm={`‘${open.name}’ 항목을 지워요.`} />
      )}
    </div>
  )
}
