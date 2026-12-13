import { monthOf } from '../months'
import { isBlank, won } from '../money'
import type { BudgetData, FinanceData } from '../types'
import { itemAmounts } from './budget'
import type { CashFlowResult } from './cashflow'
import { giftSummary, savingsSummary } from './funds'
import { cashOutflows } from './payments'

/**
 * 머리 숫자(앞으로 낼 돈 · 마련할 돈 · 결혼식 후 여유)의 ⓘ 내역 (표시 전용)
 * 새 계산 규칙을 만들지 않는다: cashFlow가 쓰는 목록(cashOutflows·savingsSummary·rows)을 나눠 담기만 하고,
 * 각 묶음의 합계가 머리 숫자와 같다(breakdown.test.ts).
 */

export interface BreakdownLine { key: string; name: string; amount: number }
export interface BreakdownGroup { total: number; lines: BreakdownLine[] }

const byAmount = (a: BreakdownLine, b: BreakdownLine) => b.amount - a.amount

/**
 * 앞으로 낼 돈 = cashFlow.totalOutflow
 * - 계약한 항목(계약 금액 입력 또는 '예산 확정')의 남은 돈: 항목별(+결제 이름)
 * - 아직 계약 전(목표·견적 기준): 대분류별
 */
export function toPayBreakdown(budget: BudgetData, f: FinanceData): { contracted: BreakdownGroup; open: BreakdownGroup; total: number } {
  const outs = cashOutflows(budget, { weddingDate: f.weddingDate, startMonth: f.startMonth })
  const items = new Map(budget.items.map((it) => [it.id, it]))
  const catName = new Map(budget.categories.map((c) => [c.id, c.name]))
  const contracted = new Map<string, BreakdownLine & { labels: Set<string> }>()
  const open = new Map<string, BreakdownLine>()
  for (const o of outs) {
    const item = items.get(o.itemId)
    if (item && itemAmounts(item).confirmed) {
      const x = contracted.get(o.itemId) ?? { key: o.itemId, name: o.itemName, amount: 0, labels: new Set<string>() }
      x.amount += o.amount
      x.labels.add(o.label === '결제 일정 미입력' ? '남은 금액' : o.label)
      contracted.set(o.itemId, x)
    } else {
      const key = item?.categoryId ?? 'misc'
      const x = open.get(key) ?? { key, name: catName.get(key) ?? '미분류', amount: 0 }
      x.amount += o.amount
      open.set(key, x)
    }
  }
  const cLines = [...contracted.values()].map(({ labels, ...x }) => ({ ...x, name: labels.size === 1 ? `${x.name} ${[...labels][0]}` : x.name })).sort(byAmount)
  const oLines = [...open.values()].sort(byAmount)
  const sum = (ls: BreakdownLine[]) => ls.reduce((s, x) => s + x.amount, 0)
  return { contracted: { total: sum(cLines), lines: cLines }, open: { total: sum(oLines), lines: oLines }, total: outs.reduce((s, o) => s + o.amount, 0) }
}

export interface FundsBreakdown {
  startCash: number
  startMonth: string
  savings: { total: number; first: string; last: string; monthly: number | null; future: boolean; hasActual: boolean }
  /** cashFlow rows에 들어온 축의금 = 받은 것(기준 달 뒤) + 남은 예상 */
  gift: { total: number; received: number; expectedPart: number; expected: number; guests: number; perGuest: number; ratioPct: number }
  /** 마련할 돈에 넣지 않는 실제 대출 원금 (참고 줄) */
  loans: number
  total: number
}

/** 마련할 돈 = cashFlow.ownFunds = 가진 돈 + 저축 + 축의금 */
export function fundsBreakdown(f: FinanceData, flow: CashFlowResult, todayMonth: string): FundsBreakdown {
  const save = savingsSummary(f, todayMonth)
  const used = save.rows.map((r) => r.used)
  const savingsTotal = used.reduce((s, x) => s + x, 0)
  const g = giftSummary(f)
  const giftTotal = flow.rows.reduce((s, r) => s + r.gift, 0)
  const months = new Set(flow.rows.map((r) => r.month))
  const received = f.gift.received.filter((r) => months.has(monthOf(r.date)) && monthOf(r.date) > f.startMonth).reduce((s, r) => s + won(r.amount), 0)
  return {
    startCash: won(f.startCash),
    startMonth: f.startMonth,
    savings: {
      total: savingsTotal,
      first: save.rows[0]?.month ?? '',
      last: save.rows[save.rows.length - 1]?.month ?? '',
      monthly: used.length && used.every((x) => x === used[0]) ? used[0] : null,
      future: save.rows.every((r) => r.month >= todayMonth),
      hasActual: save.actualTotal > 0,
    },
    gift: {
      total: giftTotal, received, expectedPart: giftTotal - received, expected: g.expected,
      guests: Number(f.gift.guests) || 0, perGuest: won(f.gift.perGuest), ratioPct: isBlank(f.gift.ratioPct) ? 100 : Number(f.gift.ratioPct),
    },
    loans: f.credit.loans.reduce((s, l) => s + (l.executedDate ? won(l.principal) : 0), 0),
    total: flow.ownFunds,
  }
}

/** 축의금 받기 전 부족의 기준: 그 달까지 낼 돈과 그때까지 모인 돈(가진 돈 + 저축 …) */
export function preGiftBasis(flow: CashFlowResult): { month: string; paidOut: number; gathered: number; balance: number } | null {
  if (flow.preGiftShortfall <= 0) return null
  const month = flow.preGiftLow.month
  const paidOut = flow.rows.filter((r) => r.month <= month).reduce((s, r) => s + r.outflow, 0)
  const balance = flow.preGiftLow.amount
  return { month, paidOut, gathered: balance + paidOut, balance }
}
