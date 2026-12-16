import { daysBetween, monthOf } from '../months'
import { isBlank, won } from '../money'
import type { BudgetData, FinanceData } from '../types'
import { budgetTotals, type BudgetTotals } from './budget'
import { cashFlow, type CashFlowResult } from './cashflow'
import { giftSummary, savingsSummary, type GiftSummary, type SavingsSummary } from './funds'
import { cashOutflows, remainingInstallments, totalPaid } from './payments'

/**
 * 오늘 기준 실제 보유 현금: 보유 자금 + 입력한 저축 실적 + 받은 축의금 + 실행한 대출
 * − 기준월 이후 낸 결제(할부는 지난 납부분만) − 상환한 대출.
 * 예상값(목표 저축·예상 축의금)은 넣지 않는다.
 */
export function currentCash(budget: BudgetData, f: FinanceData, today: string): number {
  const tm = monthOf(today)
  const inRange = (date: string) => !!date && monthOf(date) > f.startMonth && date <= today
  let cash = won(f.startCash)
  for (const s of f.savings) if (!isBlank(s.actual) && s.month > f.startMonth && s.month <= tm) cash += won(s.actual)
  for (const g of f.gift.received) if (inRange(g.date)) cash += won(g.amount)
  for (const l of f.credit.loans) {
    if (inRange(l.executedDate)) cash += won(l.principal)
    for (const r of l.repayments) if (inRange(r.date)) cash -= won(r.amount)
  }
  for (const o of cashOutflows(budget, { weddingDate: f.weddingDate, startMonth: f.startMonth })) if (o.paid && o.month <= tm) cash -= o.amount
  return cash
}

/** 오늘 기준 남은 대출 원금 + 남은 할부 금액 */
export function remainingDebt(budget: BudgetData, f: FinanceData, today: string): { loans: number; installments: number; total: number } {
  let loans = 0
  for (const l of f.credit.loans) {
    if (l.executedDate && l.executedDate <= today) loans += won(l.principal)
    for (const r of l.repayments) if (r.date && r.date <= today) loans -= won(r.amount)
  }
  loans = Math.max(0, loans)
  const installments = remainingInstallments(budget, monthOf(today))
  return { loans, installments, total: loans + installments }
}

export interface Dashboard {
  totals: BudgetTotals
  flow: CashFlowResult
  savings: SavingsSummary
  gift: GiftSummary
  spentToDate: number
  cashNow: number
  debt: { loans: number; installments: number; total: number }
  dday: number
}

/** 9-5 대시보드 지표 묶음 */
export function dashboard(budget: BudgetData, f: FinanceData, today: string): Dashboard {
  return {
    totals: budgetTotals(budget),
    flow: cashFlow(budget, f, monthOf(today)),
    savings: savingsSummary(f, monthOf(today)),
    gift: giftSummary(f),
    spentToDate: totalPaid(budget),
    cashNow: currentCash(budget, f, today),
    debt: remainingDebt(budget, f, today),
    dday: f.weddingDate ? daysBetween(today, f.weddingDate) : 0,
  }
}

/** 결혼 비용 목표와 비교할 때는 기존 통합 문서에서도 전세 원금을 제외한다. */
export function expenseReview(budget: BudgetData) {
  const totals = budgetTotals({ ...budget, separateDeposit: true })
  return { ...totals, difference: totals.hasTarget ? totals.expected - totals.targetTotal : null }
}

export function extraSaving(savings: SavingsSummary, month: string, shortfall: number) {
  const months = savings.rows.filter(r => r.month >= month && r.people.some(p => isBlank(p.actual))).length
  return months ? Math.ceil(shortfall / months) : null
}
