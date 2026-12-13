import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { monthLabel } from '../lib/defaults'
import { pct } from '../lib/format'
import type { Task } from '../lib/types'

export function monthStats(tasks: Task[], m: string) {
  // '안 해도 됨'(해당 없음)은 진행률에서 뺀다
  const all = tasks.filter((t) => t.month === m && t.status !== '해당 없음')
  const done = all.filter((t) => t.status === '완료').length
  return { total: all.length, done, pct: pct(done, all.length) }
}

export function MonthCard({ tasks, month, selected, onClick }: { tasks: Task[]; month: string; selected?: boolean; onClick: () => void }) {
  const s = monthStats(tasks, month)
  return (
    <button onClick={onClick} aria-pressed={selected}
      className={cn('min-h-11 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary/50', selected && 'border-primary ring-2 ring-primary/30')}>
      <div className="flex items-baseline justify-between gap-2">
        <strong className="text-[15px]">{monthLabel(month)}</strong>
        <span className="num text-sm text-muted-foreground">{s.done}/{s.total}</span>
      </div>
      <Progress value={s.pct} className="mt-2 h-2" />
    </button>
  )
}
