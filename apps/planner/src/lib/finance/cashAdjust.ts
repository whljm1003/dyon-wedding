import { paymentTitle } from '../paymentList'
import { isBlank, won } from '../money'
import { monthOf } from '../months'
import type { BudgetData, BudgetItem, Payment, PlannerData } from '../types'
import { itemAmounts, paymentAmount } from './budget'
import { installmentSchedule, isInstallment, paymentDate } from './payments'
import { splitByPayer } from './people'

/**
 * 이미 '지금 가진 돈'에 들어 있다고 보는 결제 금액 (cashOutflows가 현금 흐름에서 빼지 않는 부분과 같다):
 * 낸 결제 중 날짜가 없거나, 실제 결제일(할부는 각 납부월)이 가진 돈 기준 달 안이거나 그 전인 금액.
 * 계산 함수는 그대로 두고, 이 금액이 바뀐 만큼 사용자가 넣은 '가진 돈'을 맞춰 준다.
 */
export function absorbedPayment(item: BudgetItem, p: Payment, startMonth: string): number {
  // 신혼집 자기부담금 결제는 '신혼집용' 돈에서 나가므로 일반 가진 돈을 맞추지 않는다
  if (!p.paid || itemAmounts(item).excluded || item.linked === 'homeOwnShare') return 0
  const amount = paymentAmount(p)
  if (amount <= 0) return 0
  const date = paymentDate(p)
  if (!date) return amount
  const month = monthOf(date)
  if (!isInstallment(p)) return month <= startMonth ? amount : 0
  return installmentSchedule(amount, Number(p.months), p.firstMonth || month).filter((x) => x.month <= startMonth).reduce((s, x) => s + x.amount, 0)
}

export const absorbedTotal = (budget: BudgetData, startMonth: string) =>
  budget.items.reduce((s, it) => s + (it.payments ?? []).reduce((t, p) => t + absorbedPayment(it, p, startMonth), 0), 0)

/** 낸 사람별로 나눈 absorbedTotal (같이 = 반반) */
export function absorbedByPerson(budget: BudgetData, startMonth: string): { groom: number; bride: number } {
  const r = { groom: 0, bride: 0 }
  for (const it of budget.items) for (const p of it.payments ?? []) {
    const a = absorbedPayment(it, p, startMonth)
    if (!a) continue
    const x = splitByPayer(a, p.paidBy)
    r.groom += x.groom; r.bride += x.bride
  }
  return r
}

const absorbedMap = (budget: BudgetData, startMonth: string) => {
  const m = new Map<string, { label: string; amount: number }>()
  for (const it of budget.items) for (const p of it.payments ?? []) {
    const amount = absorbedPayment(it, p, startMonth)
    if (amount) m.set(JSON.stringify([it.id, p.id]), { label: paymentTitle(it, p), amount })
  }
  return m
}

export interface CashAdjustResult {
  /** 가진 돈에서 뺀 금액 (음수면 더함) */
  delta: number
  from: number
  to: number
  /** 바뀐 결제: 이름과 늘어난(+)·줄어든(−) 금액 */
  changes: { label: string; amount: number }[]
}

/** applyWithCashAdjust와 같고, 토스트에 쓸 전후 금액·바뀐 결제까지 돌려준다 */
export function applyWithCashAdjustDetail(d: PlannerData, fn: (d: PlannerData) => void): CashAdjustResult {
  const sm = d.finance.startMonth
  const from = won(d.finance.startCash)
  const before = absorbedMap(d.budget, sm)
  const delta = applyWithCashAdjust(d, fn)
  if (!delta) return { delta: 0, from, to: from, changes: [] }
  const after = absorbedMap(d.budget, sm)
  const changes: { label: string; amount: number }[] = []
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const diff = (after.get(id)?.amount ?? 0) - (before.get(id)?.amount ?? 0)
    if (diff) changes.push({ label: (after.get(id) ?? before.get(id))!.label, amount: diff })
  }
  return { delta, from, to: won(d.finance.startCash), changes }
}

/**
 * 수정 fn을 적용하면서, 기준 달 안에 낸 결제가 늘거나 줄면 그만큼 가진 돈을 빼거나 더한다.
 * 기준 달·가진 돈을 직접 바꾼 수정이거나 가진 돈이 비어 있으면 건드리지 않는다. 반환값: 가진 돈에서 뺀 금액(음수면 더함)
 */
export function applyWithCashAdjust(d: PlannerData, fn: (d: PlannerData) => void): number {
  const sm = d.finance.startMonth
  const sc = d.finance.startCash
  const before = absorbedTotal(d.budget, sm)
  const beforeBy = absorbedByPerson(d.budget, sm)
  fn(d)
  if (d.finance.startMonth !== sm || d.finance.startCash !== sc || isBlank(d.finance.startCash)) return 0
  const delta = absorbedTotal(d.budget, sm) - before
  if (delta) d.finance.startCash = won(d.finance.startCash) - delta
  // 신랑·신부 칸을 넣었으면 낸 사람 몫만큼 그 사람 칸에서도 뺀다(두 칸의 합 = 가진 돈 유지)
  const bp = d.finance.startCashByPerson
  if (bp && (!isBlank(bp.groom) || !isBlank(bp.bride))) {
    const a = absorbedByPerson(d.budget, sm)
    const dg = a.groom - beforeBy.groom, db = a.bride - beforeBy.bride
    if (dg) bp.groom = won(bp.groom) - dg
    if (db) bp.bride = won(bp.bride) - db
  }
  return delta
}
