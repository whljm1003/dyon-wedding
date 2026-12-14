import { Clock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { isImportant } from '../lib/areas'
import type { Task } from '../lib/types'

/** 할 일 뱃지(오너 2026-12-14): 우선순위(최우선 빨강·높음 주황, 보통은 없음) + 일정(지난 일 주황·시계, 그 밖 회색, 날짜 미정은 없음). 글자 12px 이상 */
const BADGE = 'inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[12px] leading-none font-semibold whitespace-nowrap'
export function PriorityBadge({ priority }: { priority?: string }) {
  if (priority === '최우선') return <span data-badge="priority" className={cn(BADGE, 'bg-danger-soft text-destructive')}>최우선</span>
  if (priority === '높음') return <span data-badge="priority" className={cn(BADGE, 'bg-warning-soft text-warning')}>높음</span>
  return null
}
export function ScheduleBadge({ text, late }: { text: string; late?: boolean }) {
  if (!text) return null
  return late
    ? <span data-badge="late" className={cn(BADGE, 'num bg-warning-soft text-warning')}><Clock className="size-3" aria-hidden /><span className="sr-only">지난 일정 </span>{text}</span>
    : <span data-badge="schedule" className={cn(BADGE, 'num bg-muted text-muted-foreground')}>{text}</span>
}

/** 뱃지 묶음: 끝난 할 일은 우선순위 뱃지를 숨긴다 */
export function TaskBadges({ task: t, schedule, late, children }: { task: Pick<Task, 'priority' | 'status'>; schedule?: string; late?: boolean; children?: React.ReactNode }) {
  const pr = t.status !== '완료' && isImportant(t)
  if (!pr && !schedule && !children) return null
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      {pr && <PriorityBadge priority={t.priority} />}
      <ScheduleBadge text={schedule ?? ''} late={late} />
      {children}
    </span>
  )
}

