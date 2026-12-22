import { addMonths, monthOf } from '../months'
import type { BudgetData, BudgetItem, Payment } from '../types'
import { expenseBudget, itemAmounts, paymentAmount } from './budget'

/**
 * 할부 일정: 총액을 개월 수로 나눈 정수 월 납부액. 나머지는 첫 달에 더한다.
 * 예) 5,000,000원 3개월 → 1,666,668 / 1,666,666 / 1,666,666
 */
export function installmentSchedule(amount: number, months: number, firstMonth: string): { month: string; amount: number }[] {
  const n = Math.max(1, Math.floor(months || 1))
  const each = Math.floor(amount / n)
  const rest = amount - each * n
  return Array.from({ length: n }, (_, i) => ({ month: addMonths(firstMonth, i), amount: each + (i === 0 ? rest : 0) }))
}

export const isInstallment = (p: Payment) => p.plan === '할부' && Number(p.months) > 1

/** 결제가 일어나는(일어난) 날짜: 완료면 실제일, 아니면 예정일 */
export const paymentDate = (p: Payment) => (p.paid ? p.paidDate || p.dueDate : p.dueDate)

/** 기준월 말까지 낸 할부 금액과 남은 할부 금액 */
export function installmentProgress(p: Payment, asOfMonth: string) {
  const amount = paymentAmount(p)
  const start = p.firstMonth || monthOf(paymentDate(p))
  if (!isInstallment(p) || !start) return { paidSoFar: p.paid ? amount : 0, left: p.paid ? 0 : amount, start }
  if (!p.paid) return { paidSoFar: 0, left: amount, start }
  const sch = installmentSchedule(amount, Number(p.months), start)
  const paidSoFar = sch.filter((x) => x.month <= asOfMonth).reduce((s, x) => s + x.amount, 0)
  return { paidSoFar, left: amount - paidSoFar, start }
}

export interface CashOut {
  month: string
  amount: number
  itemId: string
  itemName: string
  paymentId?: string
  label: string
  /** 결제 완료 건 */
  paid: boolean
  /** 날짜가 없어 결혼식 날로 가정한 금액 */
  assumed: boolean
  installment?: { index: number; count: number }
}

export interface CashOutOptions {
  weddingDate: string
  /** 보유 자금 기준월 — 이 달까지 낸 돈은 보유 자금에 이미 반영된 것으로 본다 */
  startMonth: string
}

/**
 * 결제 일정 → 월별 현금 유출 목록.
 * - 지출 합계는 결제 총액을 한 번만 세고(itemAmounts), 현금흐름에는 이 목록(할부는 월 납부액)만 쓴다 → 중복 합산 없음
 * - 완료된 결제 중 날짜가 없거나 기준월 이전인 것은 보유 자금에 반영된 것으로 보고 제외
 * - 아직 안 낸 결제가 기준월 이전 날짜면 첫 달로 미룸(연체분)
 * - 결제 일정이 없는 남은 금액은 결혼식 날 지급으로 가정(축의금보다 먼저)
 */
export function cashOutflows(budget: BudgetData, opt: CashOutOptions): CashOut[] {
  const wedMonth = monthOf(opt.weddingDate)
  const first = addMonths(opt.startMonth, 1)
  const out: CashOut[] = []
  for (const item of expenseBudget(budget).items) {
    const a = itemAmounts(item)
    if (a.excluded) continue
    for (const p of item.payments ?? []) out.push(...paymentOutflows(item, p, wedMonth, opt.startMonth, first))
    const unscheduled = Math.max(0, a.base - a.scheduled)
    if (unscheduled > 0) out.push({ month: wedMonth, amount: unscheduled, itemId: item.id, itemName: item.name, label: '결제 일정 미입력', paid: false, assumed: true })
  }
  return out
}

function paymentOutflows(item: BudgetItem, p: Payment, wedMonth: string, startMonth: string, first: string): CashOut[] {
  const amount = paymentAmount(p)
  if (amount <= 0) return []
  const date = paymentDate(p)
  if (p.paid && !date) return [] // 날짜 없는 완료 건 = 이미 보유 자금에 반영
  const assumed = !date
  const month = monthOf(date) || wedMonth
  const parts = isInstallment(p)
    ? installmentSchedule(amount, Number(p.months), p.firstMonth || month).map((x, i, arr) => ({ ...x, installment: { index: i + 1, count: arr.length } }))
    : [{ month, amount }]
  const res: CashOut[] = []
  for (const x of parts) {
    let m = x.month
    if (m <= startMonth) {
      if (p.paid) continue
      m = first
    }
    res.push({ month: m, amount: x.amount, itemId: item.id, itemName: item.name, paymentId: p.id, label: p.kind, paid: p.paid, assumed, installment: 'installment' in x ? x.installment : undefined })
  }
  return res
}

export interface ScheduledPayment { item: BudgetItem; payment: Payment; date: string }

/** 결제 일정 목록 (예정일·실제일 기준) */
export function listPayments(budget: BudgetData): ScheduledPayment[] {
  const res: ScheduledPayment[] = []
  for (const item of budget.items) for (const p of item.payments ?? []) res.push({ item, payment: p, date: paymentDate(p) })
  return res.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))
}

/** 아직 안 낸 결제 중 기한이 지났거나 days일 이내인 것 */
export function upcomingPayments(budget: BudgetData, today: string, days = 30): ScheduledPayment[] {
  const limit = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10) + days)).toISOString().slice(0, 10)
  return listPayments(budget).filter((x) => !x.payment.paid && x.payment.dueDate && x.payment.dueDate <= limit)
}

/** 특정 달에 예정·완료된 결제 */
export const paymentsInMonth = (budget: BudgetData, month: string) => listPayments(budget).filter((x) => monthOf(x.date) === month)

/** 지금까지 결제 완료한 총액 (할부도 총액) */
export const totalPaid = (budget: BudgetData) => expenseBudget(budget).items.reduce((s, it) => s + itemAmounts(it).paid, 0)

/** 결제 완료한 할부 중 기준월 이후 남은 납부액 합계 */
export function remainingInstallments(budget: BudgetData, asOfMonth: string): number {
  let s = 0
  for (const it of expenseBudget(budget).items) for (const p of it.payments ?? []) if (p.paid && isInstallment(p)) s += installmentProgress(p, asOfMonth).left
  return s
}

export interface UndatedRemaining { item: BudgetItem; kind: string; amount: number }

/**
 * 날짜 없는 남은 결제 (표시용): 확정(계약·확정)한 항목 중 아직 낼 돈이 있는데
 * 예정일이 잡힌 미결제 금액으로 다 덮이지 않는 부분. 예: 날짜를 아직 안 정한 예식장 잔금
 * 계산 기준은 itemAmounts 그대로 — 새 계산 규칙을 만들지 않는다.
 */
export function undatedRemaining(budget: BudgetData): UndatedRemaining[] {
  const out: UndatedRemaining[] = []
  for (const item of expenseBudget(budget).items) {
    const a = itemAmounts(item)
    if (!a.confirmed || a.excluded || a.remaining <= 0) continue
    const dated = (item.payments ?? []).filter((p) => !p.paid && p.dueDate).reduce((s, p) => s + paymentAmount(p), 0)
    const amount = a.remaining - dated
    if (amount <= 0) continue
    const undatedPay = (item.payments ?? []).find((p) => !p.paid && !p.dueDate)
    out.push({ item, kind: undatedPay ? undatedPay.kind : '남은 금액', amount })
  }
  return out
}
