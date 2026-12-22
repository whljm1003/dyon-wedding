import { addMonths, monthOf, monthRange } from '../months'
import { isBlank, won } from '../money'
import type { BudgetItem, FinanceData, Payer, PlannerData } from '../types'
import { homeItem, homePlan } from '../home'
import { expenseBudget, itemAmounts } from './budget'
import { cashFlow, type CashFlowResult } from './cashflow'
import { giftSummary, personTarget, remainingSavingMonths, savingMonths, savingsSummary, type SavingsSummary } from './funds'
import { cashOutflows, installmentSchedule, isInstallment, paymentDate } from './payments'

/**
 * 돈 용어 세 개(오너 결정 2026-12-11) — 화면은 이 함수의 값만 쓴다.
 * - 총 필요한 돈 = 지금까지 쓴 돈 + 앞으로 쓸 돈
 * - 모은 돈 = 지금 가진 돈 + 지금까지 쓴 돈 (누적)
 * - 더 모을 돈 = 총 필요한 돈 − 모은 돈 − 축의금 예상 (= 앞으로 쓸 돈 − 지금 가진 돈 − 축의금 예상)
 * 신랑·신부 몫: 결제는 낸 사람(같이 = 반반), 처음 가진 돈은 두 칸(비면 합계를 반반), 저축은 기록한 사람.
 */
export type PersonId = 'groom' | 'bride'
export interface Split { groom: number; bride: number }
const zero = (): Split => ({ groom: 0, bride: 0 })
const add = (a: Split, b: Split): Split => ({ groom: a.groom + b.groom, bride: a.bride + b.bride })
const sub = (a: Split, b: Split): Split => ({ groom: a.groom - b.groom, bride: a.bride - b.bride })
export const total = (s: Split) => s.groom + s.bride

/** 낸 사람 몫으로 나누기. 같이(또는 미입력)는 반반, 홀수 1원은 신랑 */
export function splitByPayer(amount: number, payer?: Payer): Split {
  if (payer === 'groom') return { groom: amount, bride: 0 }
  if (payer === 'bride') return { groom: 0, bride: amount }
  const g = Math.ceil(amount / 2)
  return { groom: g, bride: amount - g }
}

/** 처음 가진 돈(일반): 두 칸을 넣었으면 그 값, 아니면 합계를 반반. 합계와 두 칸이 어긋나면 차이를 반반 */
export function startCashSplit(f: FinanceData): Split & { byPerson: boolean } {
  const totalCash = won(f.startCash)
  const bp = f.startCashByPerson
  if (!bp || (isBlank(bp.groom) && isBlank(bp.bride))) return { ...splitByPayer(totalCash), byPerson: false }
  const s = { groom: won(bp.groom), bride: won(bp.bride) }
  const diff = splitByPayer(totalCash - total(s))
  return { ...add(s, diff), byPerson: true }
}

/**
 * 더 모을 돈을 나눌 남은 달(오너 결정 2026-12-11 "1월부터 8달"): 다음 달부터 결혼식 전달까지.
 * 결혼식 전달이 이번 달이면 이번 달 1달, 결혼식 달이거나 지났으면 0.
 */
export function monthsLeft(todayMonth: string, weddingDate: string): number {
  const wm = monthOf(weddingDate)
  if (!wm || !todayMonth || todayMonth >= wm) return 0
  return Math.max(1, monthRange(addMonths(todayMonth, 1), addMonths(wm, -1)).length)
}

/** 매달 얼마(약): 1,000원 단위로 올림 */
export const perMonth = (amount: number, months: number) => (months > 0 && amount > 0 ? Math.ceil(amount / months / 1000) * 1000 : 0)

/** 이번 달 저축 상태 */
export type SaveState = 'done' | 'partial' | 'none' | 'progress' | 'planned' | 'off'
export function saveState(target: number, actual: number | '', month: string, todayMonth: string): SaveState {
  const a = actual === '' ? null : won(actual)
  if (month > todayMonth) return target > 0 ? 'planned' : 'off'
  if (a != null && a > 0 && a >= target) return 'done'
  if (month === todayMonth) return a != null && a > 0 ? 'partial' : target > 0 ? 'progress' : 'off'
  if (a != null && a > 0) return 'partial'
  return target > 0 ? 'none' : 'off'
}

/** 저축 표의 달: 기준 달과 저축 기간을 합친 범위(이번 달 포함) */
export function savingTableMonths(f: FinanceData, todayMonth: string): string[] {
  const plan = savingMonths(f)
  const first = [f.startMonth, plan[0], todayMonth].filter(Boolean).sort()[0]
  const last = [plan[plan.length - 1], todayMonth, f.startMonth].filter(Boolean).sort().pop()!
  return monthRange(first, last)
}
/** 그 달·그 사람의 저축 목표: 저축 기간 안이면 목표, 밖이면 0 */
export const saveTarget = (f: FinanceData, personId: string, month: string) => (savingMonths(f).includes(month) ? personTarget(f, personId, month) : 0)
export const saveActual = (f: FinanceData, personId: string, month: string): number | '' => {
  const r = f.savings.find((s) => s.month === month && s.personId === personId)
  return r && !isBlank(r.actual) ? won(r.actual) : ''
}

export interface MoneySummary {
  /** 총 필요한 돈 */
  need: number
  /** 그중 신혼집 보증금 자기부담분 (결혼 비용 = need − houseNeed) */
  houseNeed: number
  /** 모은 돈 중 신혼집 보증금 몫(신혼집용 가진 돈 + 이미 낸 집 결제) */
  houseCollected: number
  /** 지금까지 쓴 돈 */
  spent: Split
  /** 앞으로 쓸 돈 */
  future: Split
  /** 지금 가진 돈(일반, 신혼집용 제외) */
  cash: Split
  /** 신혼집용으로 가진 돈 (자기부담금 중 아직 안 낸 것) */
  homeCash: Split
  /** 모은 돈 = 가진 돈(일반 + 신혼집용) + 쓴 돈 */
  collected: Split
  /** 축의금 예상 (아직 안 받은 것) */
  gift: number
  giftExpected: number
  /** 더 모을 돈 (0 아래면 0) */
  more: Split
  moreTotal: number
  savings: SavingsSummary
  monthsLeft: number
  /** 앞으로 매달 (약) */
  monthly: Split
  groomPct: number
  /** 축의금 받기 전에 큰 결제로 모자라는 달 */
  shortage: { month: string; amount: number; payment: string } | null
  flow: CashFlowResult
  startCash: ReturnType<typeof startCashSplit>
}

/**
 * 항목 하나의 쓴 돈·앞으로 쓸 돈 (총 필요한 돈 = 모든 항목의 합). 영역 카드도 이 함수를 써서 합이 늘 맞는다.
 * 결제(할부는 납부월별) 중 낸 것으로 날짜가 이번 달 이전(또는 날짜 없음)이면 쓴 돈, 나머지와 일정에 없는 금액은 앞으로 쓸 돈.
 * unscheduledPayer: 일정에 없는 금액을 누구 몫으로 볼지(신혼집 자기부담금은 가진 사람, 그 밖은 반반)
 */
export function itemMoney(item: BudgetItem, unscheduledPayer: Payer | undefined, tm: string): { spent: Split; future: Split } {
  let spent = zero(), future = zero()
  const a = itemAmounts(item)
  if (a.excluded) return { spent, future }
  for (const p of item.payments ?? []) {
    const amount = won(p.amount)
    if (amount <= 0) continue
    const date = paymentDate(p)
    const parts = isInstallment(p) ? installmentSchedule(amount, Number(p.months), p.firstMonth || monthOf(date) || tm) : [{ month: monthOf(date), amount }]
    for (const x of parts) {
      const done = p.paid && (!x.month || x.month <= tm)
      const s = splitByPayer(x.amount, p.paidBy)
      if (done) spent = add(spent, s); else future = add(future, s)
    }
  }
  const unscheduled = Math.max(0, a.base - a.scheduled)
  if (unscheduled > 0) future = add(future, splitByPayer(unscheduled, unscheduledPayer))
  return { spent, future }
}

export function moneySummary(d: Pick<PlannerData, 'budget' | 'finance' | 'homeFund'>, today: string): MoneySummary {
  const f = d.finance
  const tm = monthOf(today)
  const sm = f.startMonth
  const house = d.budget.separateDeposit ? undefined : homeItem(d)
  const hp = homePlan(d.homeFund)

  // 쓴 돈·앞으로 쓸 돈: 결제(할부는 납부월별) 중 낸 것으로 날짜가 오늘 달 이전(또는 날짜 없음)이면 쓴 돈
  let spent = zero(), future = zero(), houseSpent = 0
  for (const item of expenseBudget(d.budget).items) {
    const m = itemMoney(item, item === house ? hp.holder : undefined, tm)
    spent = add(spent, m.spent)
    future = add(future, m.future)
    if (item === house) houseSpent += total(m.spent)
  }

  // 지금 가진 돈(일반): 처음 가진 돈 + 기록한 저축 − 기준 달 뒤에 낸 결제(집 결제 제외) + 받은 축의금·대출(반반)
  const start = startCashSplit(f)
  let cash: Split = { groom: start.groom, bride: start.bride }
  for (const s of f.savings) if (!isBlank(s.actual) && s.month >= sm && s.month <= tm && (s.personId === 'groom' || s.personId === 'bride')) cash[s.personId as PersonId] += won(s.actual)
  const after = (date: string) => !!date && monthOf(date) > sm && date <= today
  for (const g of f.gift.received) if (after(g.date)) cash = add(cash, splitByPayer(won(g.amount)))
  for (const l of f.credit.loans) {
    if (after(l.executedDate)) cash = add(cash, splitByPayer(won(l.principal)))
    for (const r of l.repayments) if (after(r.date)) cash = sub(cash, splitByPayer(won(r.amount)))
  }
  for (const o of cashOutflows(d.budget, { weddingDate: f.weddingDate, startMonth: sm })) {
    if (!o.paid || o.month > tm || (house && o.itemId === house.id)) continue
    const p = d.budget.items.find((i) => i.id === o.itemId)?.payments.find((x) => x.id === o.paymentId)
    cash = sub(cash, splitByPayer(o.amount, p?.paidBy))
  }
  // 신혼집용: 마련한 자기부담금 중 아직 안 낸 것 (가진 사람 몫)
  const homeCash = !d.budget.separateDeposit && hp.ready ? splitByPayer(Math.max(0, hp.own - houseSpent), hp.holder) : zero()

  const g = giftSummary(f)
  const collected = add(add(cash, homeCash), spent)
  const need = total(spent) + total(future)
  const moreRaw = total(future) - total(cash) - total(homeCash) - g.remainingExpected
  const moreTotal = Math.max(0, moreRaw)
  const groomPct = Math.min(100, Math.max(0, f.groomSharePct ?? 50))
  const mg = Math.round((moreTotal * groomPct) / 100)
  const more = { groom: mg, bride: moreTotal - mg }
  const savings = savingsSummary(f, tm)
  const ml = savings.rows.length ? remainingSavingMonths(savings, tm) : monthsLeft(tm, f.weddingDate)

  const flow = cashFlow(d.budget, financeForFlow(d, tm), tm)
  let shortage: MoneySummary['shortage'] = null
  if (flow.preGiftShortfall > 0) {
    const m = flow.preGiftLow.month
    // 이미 마련한 신혼집 자기부담금이 아닌, 그 달 가장 큰 결제 이름
    const outs = flow.rows.find((r) => r.month === m)?.outs ?? []
    const big = (outs.filter((o) => !house || o.itemId !== house.id).length ? outs.filter((o) => !house || o.itemId !== house.id) : outs).slice().sort((a, b) => b.amount - a.amount)[0]
    shortage = { month: m, amount: flow.preGiftShortfall, payment: big ? `${big.itemName} ${big.label === '결제 일정 미입력' ? '남은 금액' : big.label}` : '' }
  }

  return {
    need, houseNeed: house ? itemAmounts(house).effective : 0, houseCollected: total(homeCash) + houseSpent,
    spent, future, cash, homeCash, collected, gift: g.remainingExpected, giftExpected: g.expected,
    more, moreTotal, savings, monthsLeft: ml, monthly: { groom: perMonth(more.groom, ml), bride: perMonth(more.bride, ml) }, groomPct, shortage, flow, startCash: start,
  }
}

/**
 * 현금 흐름 계산용 자금: 신혼집용으로 마련한 돈(처음부터 있던 돈)과
 * 저축 계획 밖의 달(기준 달 등)에 기록한 저축을 처음 가진 돈에 더한다. 저장하는 값은 바꾸지 않는다.
 */
export function financeForFlow(d: Pick<PlannerData, 'budget' | 'finance' | 'homeFund'>, tm: string): FinanceData {
  const f = d.finance
  const sm = f.startMonth
  const hp = homePlan(d.homeFund)
  const plan = new Set(savingMonths(f))
  const extra = f.savings.filter((s) => !isBlank(s.actual) && s.month >= sm && s.month <= tm && !plan.has(s.month)).reduce((t, x) => t + won(x.actual), 0)
  const houseStart = !d.budget.separateDeposit && hp.ready ? Math.max(0, hp.own - houseAbsorbed(d, sm)) : 0
  return { ...f, startCash: won(f.startCash) + houseStart + extra }
}

/** 집 결제 중 기준 달 안에 이미 낸 것(현금 흐름이 빼지 않는 부분) */
function houseAbsorbed(d: Pick<PlannerData, 'budget'>, sm: string) {
  const it = homeItem(d)
  if (!it) return 0
  return it.payments.filter((p) => p.paid && (!paymentDate(p) || monthOf(paymentDate(p)) <= sm)).reduce((s, p) => s + won(p.amount), 0)
}
