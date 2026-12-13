import { Checkbox } from '@/components/ui/checkbox'
import { formatKoDate } from '../lib/dates'
import type { Task } from '../lib/types'
import { ListRow } from './EntitySheet'
import { PriorityPill, StatusPill } from './status'

/** 할 일 한 줄(읽기 전용): 완료 체크만 바로, 나머지는 눌러서 상세 */
export function TaskItem({ task: t, onToggle, onOpen }: { task: Task; onToggle: (done: boolean) => void; onOpen: () => void }) {
  const done = t.status === '완료'
  return (
    <ListRow
      dim={done}
      lead={<label className="grid size-11 cursor-pointer place-items-center"><Checkbox checked={done} onCheckedChange={(c) => onToggle(!!c)} aria-label={`${t.name} 완료`} className="size-6" /></label>}
      title={t.name}
      meta={<>
        {t.kind === '정할 일' && <span className="font-semibold text-info">정할 일</span>}
        {t.kind === '정할 일' && done && t.decision && <span>· 정함: {t.decision}</span>}
        <span>{t.category}</span>
        {t.priority !== '보통' && <PriorityPill priority={t.priority} />}
        {!done && t.status !== '미확인' && <StatusPill status={t.status} />}
        {t.due && <span>· 마감 {formatKoDate(t.due, { year: false })}</span>}
      </>}
      onOpen={onOpen}
    />
  )
}
