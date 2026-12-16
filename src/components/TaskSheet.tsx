import { HomeTopicSelect } from './HomeTopics'
import { HOME_TOPIC_LABEL, homeTopicOfTask, taskArea } from '../lib/areas'
import { useState } from 'react'
import { monthOf, todayStr } from '../lib/months'
import { scheduleText } from '../lib/areas'
import { MONTHS, monthLabel, STATUSES, TASK_CATEGORIES } from '../lib/defaults'
import { checkText } from '../lib/validate'
import type { PlannerData, Task } from '../lib/types'
import { DetailList, EntitySheet } from './EntitySheet'
import { DateInput, MonthSelect, SelectBox, TextInput } from './form'
import { Pill } from './status'
import { PriorityBadge } from './TaskBadges'
import { Button } from '@/components/ui/button'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { TaskKind } from '../lib/types'

/** 종류: 할 일 / 정할 일 */
export function KindPicker<K extends string = TaskKind>({ value, onChange, options = ['할 일', '정할 일'] as unknown as K[] }: { value: K; onChange: (v: K) => void; options?: K[] }) {
  return (
    <div role="radiogroup" aria-label="종류" className="grid gap-1 rounded-md border bg-muted/60 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((k) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)}
          className={cn('flex h-10 items-center justify-center gap-1 rounded-[8px] text-[15px] font-semibold transition-colors duration-150',
            value === k ? 'bg-card text-foreground shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground')}>
          {value === k && <Check className="size-4" aria-hidden />}{k}
        </button>
      ))}
    </div>
  )
}

export const blankTask = (month: string): Task => ({ id: '', month, category: TASK_CATEGORIES[0], name: '', priority: '보통', status: '미확인', due: '', notes: '' })

/** 할 일 상세 → 편집. task.id가 비어 있으면 새 할 일 */
export function TaskSheet({ task, open, onOpenChange, update, onCreate, onSkip }: {
  task: Task
  open: boolean
  onOpenChange: (o: boolean) => void
  update: (fn: (d: PlannerData) => void) => void
  onCreate?: (t: Task) => void
  /** '안 해도 됨' (되돌리기 토스트는 부르는 쪽에서) */
  onSkip?: () => void
}) {
  const isNew = !task.id
  return (
    <EntitySheet<Task>
      open={open} onOpenChange={onOpenChange} value={task} startInEdit={isNew}
      title={isNew ? (task.kind === '정할 일' ? '정할 일 추가' : '할 일 추가') : task.name}
      badges={isNew ? undefined : <>{task.status === '완료' && <Pill tone="success">끝남</Pill>}{task.status === '해당 없음' && <Pill tone="neutral">안 해도 됨</Pill>}<PriorityBadge priority={task.priority} /></>}
      view={
        <DetailList rows={[
          ['종류', task.kind ?? '할 일'],
          ...(task.kind === '정할 일' ? [['정한 내용', task.status === '완료' ? (task.decision || '정했어요') : '아직 안 정했어요'] as [string, string]] : []),
          ['일정', scheduleText(task, todayStr())],
          ['분류', taskArea(task) === 'home' ? '신혼집 · ' + HOME_TOPIC_LABEL[homeTopicOfTask(task)] : task.category],
          ['우선순위', task.priority],
          ['메모', task.notes],
        ]} />
      }
      validate={(d) => [checkText(d.name, { required: true, max: 80, label: '할 일' }).error].filter((x): x is string => !!x)}
      edit={(d, set) => <TaskEditFields d={d} set={set} />}
      onSave={(d) => {
        const clean = { ...d, name: checkText(d.name, { max: 80 }).value, notes: checkText(d.notes, { max: 200 }).value }
        if (isNew) onCreate?.(clean)
        else update((x) => { const i = x.tasks.findIndex((t) => t.id === d.id); if (i >= 0) x.tasks[i] = clean })
      }}
      onDelete={isNew ? undefined : () => update((x) => { x.tasks = x.tasks.filter((t) => t.id !== task.id) })}
      deleteConfirm={`‘${task.name}’ 할 일을 삭제해요.`}
      viewFooter={onSkip && task.status !== '해당 없음' && task.status !== '완료' ? <Button type="button" variant="ghost" onClick={() => { onSkip(); onOpenChange(false) }}>안 해도 됨</Button> : undefined}
    />
  )
}

/** 편집 칸. 마감일을 고를 때 '월'을 직접 바꾸지 않았다면 마감일의 달로 '월'을 맞춘다(B7) */
function TaskEditFields({ d, set }: { d: Task; set: (fn: (x: Task) => Task) => void }) {
  const [monthTouched, setMonthTouched] = useState(false)
  const [autoMonth, setAutoMonth] = useState('')
  const onDue = (v: string) => {
    const m = monthOf(v)
    const follow = !monthTouched && !!v && MONTHS.includes(m) && m !== d.month
    set((x) => ({ ...x, due: v, ...(follow ? { month: m } : {}) }))
    setAutoMonth(follow ? m : '')
  }
  return (
    <>
      <KindPicker value={d.kind ?? '할 일'} onChange={(k) => set((x) => ({ ...x, kind: k }))} />
      <TextInput label={d.kind === '정할 일' ? '정할 일' : '할 일'} required max={80} value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
      {d.kind === '정할 일' && d.status === '완료' && <TextInput label="정한 내용" max={100} value={d.decision ?? ''} onChange={(v) => set((x) => ({ ...x, decision: v }))} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <MonthSelect allowEmpty={d.category === '신혼여행'} emptyLabel="미정" label="일정 (달)" value={d.month} onChange={(v) => { setMonthTouched(true); setAutoMonth(''); set((x) => ({ ...x, month: v })) }} months={MONTHS} />
          {autoMonth && <p className="mt-1 text-[13px] text-muted-foreground">날짜에 맞춰 {monthLabel(autoMonth)}로 바꿨어요</p>}
        </div>
        <SelectBox label="분류" value={d.category} onChange={(v) => set((x) => ({ ...x, category: v, homeTopic: undefined }))} options={TASK_CATEGORIES} />
        {taskArea(d) === 'home' && <HomeTopicSelect value={homeTopicOfTask(d)} onChange={homeTopic => set(x => ({ ...x, homeTopic }))} />}
        <SelectBox label="우선순위" value={d.priority} onChange={(v) => set((x) => ({ ...x, priority: v }))} options={['최우선', '높음', '보통']} />
        <SelectBox label="상태" value={d.status} onChange={(v) => set((x) => ({ ...x, status: v }))} options={STATUSES} />
      </div>
      <DateInput label="일정 (날짜)" value={d.due} onChange={onDue} />
      <TextInput label="메모" max={200} value={d.notes} onChange={(v) => set((x) => ({ ...x, notes: v }))} />
    </>
  )
}
