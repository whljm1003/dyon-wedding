/**
 * 일정 달력용 이벤트 (기존 데이터에서 파생 — 새 필드 없음)
 * - 할 일: 마감일(due)이 있는 것
 * - 결제: 완료면 실제 결제일(없으면 예정일), 아니면 예정일
 * - 결혼식 날
 */
import { WEDDING_DATE } from './dates'
import { monthOf } from './months'
import { won } from './money'
import type { PlannerData } from './types'

export type CalEvent =
  | { kind: 'task'; date: string; id: string; title: string; done: boolean; taskId: string; category: string; priority: string }
  | { kind: 'payment'; date: string; id: string; title: string; done: boolean; itemId: string; paymentId: string; amount: number; label: string }
  | { kind: 'wedding'; date: string; id: string; title: string; done: false }

export function calendarEvents(data: Pick<PlannerData, 'tasks' | 'budget'> & { finance?: { weddingDate?: string } }, month?: string): CalEvent[] {
  const inMonth = (d: string) => !!d && (!month || monthOf(d) === month)
  const out: CalEvent[] = []
  for (const t of data.tasks) {
    if (inMonth(t.due)) out.push({ kind: 'task', date: t.due, id: `t-${t.id}`, title: t.name, done: t.status === '완료', taskId: t.id, category: t.category, priority: t.priority })
  }
  for (const it of data.budget.items) {
    for (const p of it.payments ?? []) {
      const date = p.paid ? p.paidDate || p.dueDate : p.dueDate
      if (inMonth(date)) out.push({ kind: 'payment', date, id: `p-${p.id}`, title: `${it.name} · ${p.kind}`, done: p.paid, itemId: it.id, paymentId: p.id, amount: won(p.amount), label: p.kind })
    }
  }
  const wd = data.finance?.weddingDate || WEDDING_DATE
  if (inMonth(wd)) out.push({ kind: 'wedding', date: wd, id: 'wedding', title: '결혼식 · 문학의집', done: false })
  const order = { wedding: 0, payment: 1, task: 2 }
  return out.sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind])
}

/** 날짜별 묶음 */
export function eventsByDate(events: CalEvent[]): Map<string, CalEvent[]> {
  const m = new Map<string, CalEvent[]>()
  for (const e of events) {
    if (!m.has(e.date)) m.set(e.date, [])
    m.get(e.date)!.push(e)
  }
  return m
}

/** 달력 칸 요약: 할 일 수, 결제 수(미완료/완료), 결혼식 여부 */
export function daySummary(events: CalEvent[] = []) {
  return {
    tasks: events.filter((e) => e.kind === 'task').length,
    tasksOpen: events.filter((e) => e.kind === 'task' && !e.done).length,
    payments: events.filter((e) => e.kind === 'payment').length,
    paymentsOpen: events.filter((e) => e.kind === 'payment' && !e.done).length,
    wedding: events.some((e) => e.kind === 'wedding'),
  }
}
