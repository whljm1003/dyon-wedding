import { daysBetween, monthOf } from './months'
import { isOverdueTask } from './tasks'
import { isLate, scheduleKey, scheduleMonth } from './areas'
import { loanStep } from './home'
import { listPayments, undatedRemaining } from './finance/payments'
import type { BudgetData, BudgetItem, Payment, PlannerData, Task } from './types'

/**
 * 대시보드 '이번 달 · 다음 달' 묶음: 쓸 돈(결제 예정) · 정할 일 · 할 일.
 * 새 엔티티 없이 기존 결제 일정·할 일(종류)·신혼여행 마감일·신혼집 잔금일에서 만든다.
 */
export type SpendEntry =
  | { type: 'payment'; item: BudgetItem; payment: Payment; overdue: boolean }
  | { type: 'undated'; item: BudgetItem; kind: string; amount: number }
export type DecideEntry = { type: 'task'; task: Task } | { type: 'trip'; due: string }
export type TodoEntry = { type: 'task'; task: Task } | { type: 'loan'; balanceDate: string } | { type: 'homeDates' }
export interface MonthPlan { month: string; spend: SpendEntry[]; decide: DecideEntry[]; todo: TodoEntry[]; overdue: number }

const LOAN_DONE = ['승인', '실행']

/**
 * 화면에 보일 날짜 미정 결제(대시보드·체크리스트가 같이 씀).
 * 신혼집 자기부담금은 이미 마련한 돈이라 빼고, 대신 할 일 '신혼집 계약금·잔금 날짜 넣기'로 안내한다.
 */
export const undatedToShow = (budget: BudgetData) => undatedRemaining(budget).filter((u) => !u.item.linked)

export function monthPlan(d: Pick<PlannerData, 'budget' | 'tasks' | 'trip' | 'homeFund'>, month: string, today: string): MonthPlan {
  const tm = monthOf(today)
  const isThis = month === tm
  const open = (t: Task) => t.status !== '완료'
  const spend: SpendEntry[] = listPayments(d.budget)
    .filter((x) => !x.item.coveredByVenue && Number(x.payment.amount) > 0 && !x.payment.paid && x.payment.dueDate && (monthOf(x.payment.dueDate) === month || (isThis && monthOf(x.payment.dueDate) < tm)))
    .map((x) => ({ type: 'payment' as const, item: x.item, payment: x.payment, overdue: x.payment.dueDate < today }))
  // 날짜 미정 남은 결제는 이번 달 묶음에(날짜를 넣으라고)
  // 신혼집 자기부담금은 이미 마련한 돈이라 날짜 없이 '쓸 돈'에 띄우지 않는다(대신 할 일 '날짜 넣기')
  if (isThis) for (const u of undatedToShow(d.budget)) spend.push({ type: 'undated', item: u.item, kind: u.kind, amount: u.amount })

  // 할 일·정할 일은 일정(날짜, 없으면 달)으로 그 달에 넣는다. 이번 달에는 지난 일정인데 안 끝난 것도 맨 위에(세 영역 + 자금)
  const inMonth = (t: Task) => open(t) && t.status !== '해당 없음' && (scheduleMonth(t) === month || (isThis && isLate(t, today)))
  const late = (a: Task, b: Task) => Number(isLate(b, today)) - Number(isLate(a, today)) || scheduleKey(a).localeCompare(scheduleKey(b))
  const decide: DecideEntry[] = d.tasks.filter((t) => t.kind === '정할 일' && inMonth(t)).sort(late).map((task) => ({ type: 'task' as const, task }))
  const tripDue = d.trip.decideBy
  if (!d.trip.chosenId && tripDue && (monthOf(tripDue) === month || (isThis && monthOf(tripDue) < tm))) decide.push({ type: 'trip', due: tripDue })

  const todo: TodoEntry[] = d.tasks.filter((t) => t.kind !== '정할 일' && inMonth(t)).sort(late).map((task) => ({ type: 'task' as const, task }))
  // 전세대출: 승인 전이고 잔금일이 2달 안이면 이번 달 할 일로
  const bal = d.homeFund.balanceDate
  if (isThis && bal && !LOAN_DONE.includes(loanStep(d.homeFund.loanStatus)) && daysBetween(today, bal) <= 61) todo.unshift({ type: 'loan', balanceDate: bal })

  // 신혼집 계약금·잔금 날짜가 없으면 이번 달 할 일에 '날짜 넣기' 한 줄
  const house = d.budget.items.find((i) => i.linked === 'homeOwnShare')
  if (isThis && house && (!d.homeFund.contractDate || !d.homeFund.balanceDate)) todo.unshift({ type: 'homeDates' })

  return { month, spend, decide, todo, overdue: isThis ? d.tasks.filter((t) => isOverdueTask(t, tm)).length : 0 }
}
