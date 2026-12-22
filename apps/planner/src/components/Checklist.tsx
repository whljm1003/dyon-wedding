import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { EntitySheet } from './EntitySheet'
import { MemoInput, TextInput } from './form'
import { checkText } from '../lib/validate'

export interface CheckRow { id: string; name: string; done: boolean; notes?: string }

/**
 * 직접 추가·수정·삭제·체크하는 체크리스트(신혼집·신혼여행).
 * 줄을 누르면 이름·메모를 고치거나 지울 수 있고, 체크는 왼쪽 상자로 바로.
 */
export function Checklist({ items, onToggle, onSave, onDelete, onAdd, addLabel, withNotes, adding: addingProp, onAddingChange }: {
  items: CheckRow[]
  onToggle: (id: string, done: boolean) => void
  onSave: (row: CheckRow) => void
  onDelete: (id: string) => void
  onAdd: (name: string) => void
  addLabel: string
  withNotes?: boolean
  /** 추가 시트를 밖에서 연다(체크리스트 탭 묶음 ⋯ → 항목 추가). 주면 아래 '+ 추가' 줄을 숨긴다 */
  adding?: boolean
  onAddingChange?: (v: boolean) => void
}) {
  const [open, setOpen] = useState<CheckRow | null>(null)
  const [addingOwn, setAddingOwn] = useState(false)
  const controlled = onAddingChange !== undefined
  const adding = controlled ? !!addingProp : addingOwn
  const setAdding = controlled ? onAddingChange : setAddingOwn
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
                {x.notes && <span className="block text-[13px] text-muted-foreground"><span className="whitespace-pre-line [overflow-wrap:anywhere]">{x.notes}</span></span>}
              </span>
            </button>
          </li>
        ))}
        {items.length === 0 && <li className="py-3 text-[15px] text-muted-foreground">아직 없어요.</li>}
      </ul>
      {!controlled && <button type="button" onClick={() => setAdding(true)} className="flex min-h-11 w-full items-center gap-2 text-left text-[15px] font-semibold text-primary hover:bg-muted/50">
        <Plus className="size-4" aria-hidden />{addLabel}
      </button>}
      {adding && (
        <EntitySheet<{ name: string }> asDialog open onOpenChange={(o) => !o && setAdding(false)} value={{ name: '' }} startInEdit view={null} title={addLabel}
          validate={(d) => [checkText(d.name, { required: true, max: 80, label: '항목' }).error].filter((e): e is string => !!e)}
          edit={(d, set) => <TextInput label="항목" required max={80} value={d.name} onChange={(v) => set(() => ({ name: v }))} />}
          onSave={(d) => onAdd(checkText(d.name, { max: 80 }).value)} />
      )}
      {open && (
        <EntitySheet<CheckRow> asDialog open onOpenChange={(o) => !o && setOpen(null)} value={open} startInEdit view={null} title="항목"
          validate={(d) => [checkText(d.name, { required: true, max: 80, label: '항목' }).error].filter((e): e is string => !!e)}
          edit={(d, set) => <>
            <TextInput label="항목" required max={80} value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
            {withNotes && <MemoInput value={d.notes ?? ''} onChange={(v) => set((x) => ({ ...x, notes: v }))} />}
          </>}
          onSave={(d) => onSave({ ...d, name: checkText(d.name, { max: 80 }).value })}
          onDelete={() => onDelete(open.id)} deleteConfirm={`‘${open.name}’ 항목을 삭제해요.`} />
      )}
    </div>
  )
}
