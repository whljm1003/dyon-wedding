import { addMonths, monthOf, monthRange, lastOf } from '../months'
import { won } from '../money'
import type { BudgetData, FinanceData } from '../types'
import { budgetTotals } from './budget'
import { giftSummary, repaymentCapacity, savingMonths, savingsSummary } from './funds'
import { cashOutflows, type CashOut } from './payments'

export interface CashRow {
  month: string
  opening: number
  savings: number
  gift: number
  loanIn: number
  /** 결제·할부 유출 */
  outflow: number
  /** 대출 상환(기록 + 계획) + 이자 */
  repay: number
  /** 결혼 후 상환 재원(두 사람 월 부담액 중 실제로 필요한 만큼) */
  contrib: number
  closing: number
  /** 축의금 반영 전 잔액 (축의금 달만 의미 있음) */
  beforeGift: number
  loanOutstanding: number
  /** 남은 부채 = 대출 잔액 + 현금 부족분 + 이후 할부 */
  debt: number
  short: boolean
  outs: CashOut[]
}

export interface CashFlowResult {
  rows: CashRow[]
  weddingMonth: string
  giftMonth: string
  /** 축의금 받기 전 최저 잔액과 그 달 */
  preGiftLow: { month: string; amount: number }
  /** 축의금 받기 전 부족액 (0 이상) */
  preGiftShortfall: number
  /** 전체 지출 − (보유 + 저축 + 축의금): 대출·할부 없이는 모자라는 금액 */
  finalShortfall: number
  totalOutflow: number
  ownFunds: number
  /** 결혼식(축의금 수령) 달 말 기준 남은 대출 + 부족분 + 이후 할부 — 한도 비교 기준 (D8) */
  debtAtWedding: number
  creditLimit: number
  overLimit: number
  /** 부채가 0이 되는 달 (없으면 null) */
  payoffMonth: string | null
  /** 최대 계산 범위 안에 다 갚지 못함 */
  unresolved: boolean
}

const MAX_EXTRA_MONTHS = 36

/**
 * 월별 실제 현금 잔액 (예상 포함).
 * - 축의금은 수령 예정월에만 들어오고, 같은 달 결제를 먼저 뺀 잔액을 '축의금 수령 전 잔액'으로 본다.
 * - 대출 한도는 현금에 넣지 않는다. 실제 실행한 대출 원금만 실행월에 들어온다.
 * - 결혼 후(상환 시작월부터) 두 사람의 월 부담액은 부족분·대출 상환에 필요한 만큼만 들어온다.
 */
export function cashFlow(budget: BudgetData, f: FinanceData, todayMonth = ''): CashFlowResult {
  const weddingMonth = monthOf(f.weddingDate)
  const gift = giftSummary(f)
  const giftMonth = gift.month || weddingMonth
  const outs = cashOutflows(budget, { weddingDate: f.weddingDate, startMonth: f.startMonth })
  const save = savingsSummary(f, todayMonth)
  const saveByMonth = new Map(save.rows.map((r) => [r.month, r.used]))
  const capacity = repaymentCapacity(f)
  const lastSave = lastOf(savingMonths(f)) ?? f.startMonth
  const first = addMonths(f.startMonth, 1)
  const after = (date: string) => monthOf(date) > f.startMonth

  const lastEvent = lastOf([...outs.map((o) => o.month), giftMonth, weddingMonth, f.repayment.goalMonth, lastSave].filter(Boolean).sort())!
  const installmentsAfter = (m: string) => outs.filter((o) => o.installment && o.month > m).reduce((s, o) => s + o.amount, 0)

  const rows: CashRow[] = []
  let cash = won(f.startCash)
  let loanOutstanding = f.credit.loans.filter((l) => !after(l.executedDate) && l.executedDate).reduce((s, l) => s + won(l.principal), 0)
  loanOutstanding -= f.credit.loans.flatMap((l) => l.repayments).filter((r) => r.date && !after(r.date)).reduce((s, r) => s + won(r.amount), 0)
  loanOutstanding = Math.max(0, loanOutstanding)
  const avgRate = (() => {
    const ls = f.credit.loans.filter((l) => won(l.principal) > 0)
    const p = ls.reduce((s, l) => s + won(l.principal), 0)
    return p ? ls.reduce((s, l) => s + won(l.principal) * (Number(l.ratePct) || 0), 0) / p : 0
  })()

  const months = monthRange(first, lastEvent)
  let extra = 0
  for (let i = 0; ; i++) {
    let m: string
    if (i < months.length) m = months[i]
    else {
      // 정해진 기간 뒤에도 부채가 남으면 다 갚을 때까지(최대 36개월) 이어서 계산
      const prev = lastOf(rows)
      if (!prev || prev.debt <= 0 || extra >= MAX_EXTRA_MONTHS) break
      m = addMonths(prev.month, 1)
      extra++
    }
    const opening = cash
    const savings = saveByMonth.get(m) ?? 0
    const monthOuts = outs.filter((o) => o.month === m)
    const outflow = monthOuts.reduce((s, o) => s + o.amount, 0)
    const loanIn = f.credit.loans.filter((l) => monthOf(l.executedDate) === m).reduce((s, l) => s + won(l.principal), 0)
    const recordedRepay = f.credit.loans.flatMap((l) => l.repayments).filter((r) => monthOf(r.date) === m).reduce((s, r) => s + won(r.amount), 0)
    const giftIn = f.gift.received.filter((r) => monthOf(r.date) === m && after(r.date)).reduce((s, r) => s + won(r.amount), 0) + (m === giftMonth ? gift.remainingExpected : 0)
    loanOutstanding += loanIn
    const interest = loanOutstanding > 0 && avgRate > 0 ? Math.round((loanOutstanding * avgRate) / 100 / 12) : 0
    loanOutstanding = Math.max(0, loanOutstanding - recordedRepay)
    const beforeGift = opening + savings + loanIn - outflow - recordedRepay - interest
    let provisional = beforeGift + giftIn
    let contrib = 0
    let plannedRepay = 0
    if (capacity > 0 && f.repayment.startMonth && m >= f.repayment.startMonth && m > lastSave) {
      const need = Math.max(0, -provisional) + loanOutstanding
      contrib = Math.min(capacity, need)
      const cover = Math.min(contrib, Math.max(0, -provisional))
      plannedRepay = Math.min(loanOutstanding, contrib - cover)
      loanOutstanding -= plannedRepay
      provisional += contrib - plannedRepay
    }
    cash = provisional
    const debt = loanOutstanding + Math.max(0, -cash) + installmentsAfter(m)
    rows.push({
      month: m, opening, savings, gift: giftIn, loanIn, outflow,
      repay: recordedRepay + plannedRepay + interest, contrib, closing: cash, beforeGift,
      loanOutstanding, debt, short: cash < 0, outs: monthOuts,
    })
  }

  const pre = rows.filter((r) => r.month <= giftMonth).map((r) => ({ month: r.month, amount: r.month === giftMonth ? r.beforeGift : r.closing }))
  const preGiftLow = pre.reduce((lo, x) => (x.amount < lo.amount ? x : lo), { month: f.startMonth, amount: won(f.startCash) })
  const totalOutflow = outs.reduce((s, o) => s + o.amount, 0)
  const ownFunds = won(f.startCash) + save.rows.reduce((s, r) => s + r.used, 0) + rows.reduce((s, r) => s + r.gift, 0)
  const giftRow = rows.find((r) => r.month === giftMonth)
  const debtAtWedding = giftRow ? giftRow.debt : 0
  const creditLimit = won(f.credit.limit)
  const last = lastOf(rows)
  let payoffMonth: string | null = null
  if (debtAtWedding > 0 || rows.some((r) => r.month > giftMonth && r.debt > 0)) {
    const firstClear = rows.find((r) => r.month >= giftMonth && r.debt <= 0 && rows.filter((q) => q.month > r.month).every((q) => q.debt <= 0))
    payoffMonth = firstClear ? firstClear.month : null
  }
  return {
    rows, weddingMonth, giftMonth,
    preGiftLow,
    preGiftShortfall: Math.max(0, -preGiftLow.amount),
    finalShortfall: Math.max(0, totalOutflow - ownFunds),
    totalOutflow, ownFunds,
    debtAtWedding, creditLimit,
    overLimit: Math.max(0, debtAtWedding - creditLimit),
    payoffMonth,
    unresolved: !!last && last.debt > 0,
  }
}

/** 예산 기준 지출 합계와 현금흐름 유출 합계가 같은지 (할부 중복 합산 방지 확인용) */
export const outflowMatchesBudget = (budget: BudgetData, f: FinanceData) =>
  cashOutflows(budget, { weddingDate: f.weddingDate, startMonth: f.startMonth }).reduce((s, o) => s + o.amount, 0) === budgetTotals(budget).expected
