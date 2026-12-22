import { addMonths, lastOf } from '../months'

export interface RepaymentRow { month: string; payment: number; interest: number; remaining: number }

export interface RepaymentPlan { rows: RepaymentRow[]; endMonth: string | null }

/**
 * 원금 상환 계획. fromMonth(결혼식 달)은 상환 0으로 시작하고, startMonth부터 매달 capacity씩 갚는다.
 * 연이율이 있으면 월 이자 = round(잔액 × 연이율 / 12)를 먼저 낸다.
 */
export function repaymentPlan(principal: number, opt: { fromMonth: string; startMonth: string; capacity: number; ratePct?: number; maxMonths?: number }): RepaymentPlan {
  const rows: RepaymentRow[] = []
  let remaining = Math.max(0, Math.round(principal))
  if (remaining === 0) return { rows, endMonth: null }
  const rate = opt.ratePct ?? 0
  const max = opt.maxMonths ?? 120
  rows.push({ month: opt.fromMonth, payment: 0, interest: 0, remaining })
  let m = opt.fromMonth
  for (let i = 0; i < max && remaining > 0; i++) {
    m = addMonths(m, 1)
    const interest = rate > 0 ? Math.round((remaining * rate) / 100 / 12) : 0
    if (m < opt.startMonth) {
      remaining += interest
      rows.push({ month: m, payment: 0, interest, remaining })
      continue
    }
    const due = remaining + interest
    const payment = Math.min(opt.capacity, due)
    remaining = due - payment
    rows.push({ month: m, payment, interest, remaining })
    if (opt.capacity <= interest) break
  }
  return { rows, endMonth: remaining === 0 ? lastOf(rows)!.month : null }
}

export interface SimInput {
  /** 전체 목표 예산 */
  targetTotal: number
  /** 현재 보유 자금 */
  startCash: number
  groomMonthly: number
  brideMonthly: number
  savingMonths: number
  guests: number
  perGuest: number
  ratioPct: number
  /** 대출·할부 가능 금액 */
  creditLimit: number
  /** 결혼 후 월 상환 여력 (두 사람 합) */
  repaymentMonthly: number
  repaymentStart: string
  weddingMonth: string
  ratePct?: number
}

export interface SimResult {
  savingsTotal: number
  /** 결혼식 전 확보 예정 자금 */
  preWedding: number
  gift: number
  /** 축의금 포함 확보 예정 자금 */
  withGift: number
  /** 축의금 수령 전 부족 — 모든 결제를 축의금 전에 한다고 볼 때(최악) */
  preGiftShortfallWorst: number
  /** 최종 예상 부족 (결혼식 이후) */
  finalShortfall: number
  /** 대출 없이 메우려면 더 저축해야 하는 월 금액 (올림) */
  extraMonthlySaving: number
  /** 대출·할부 필요 금액 */
  financingNeeded: number
  /** 한도 초과액 */
  overLimit: number
  /** 최대 가용 자금 = 축의금 포함 확보 + 한도 */
  maxAvailable: number
  repayment: RepaymentPlan
}

/** 9-4 자금 시뮬레이션: 입력 9개 → 결과. 순수 함수라 입력을 바꾸면 바로 다시 계산된다 */
export function simulate(i: SimInput): SimResult {
  const months = Math.max(0, Math.floor(i.savingMonths || 0))
  const savingsTotal = (i.groomMonthly + i.brideMonthly) * months
  const preWedding = i.startCash + savingsTotal
  const gift = Math.round((i.guests * i.perGuest * i.ratioPct) / 100)
  const withGift = preWedding + gift
  const finalShortfall = Math.max(0, i.targetTotal - withGift)
  return {
    savingsTotal, preWedding, gift, withGift,
    preGiftShortfallWorst: Math.max(0, i.targetTotal - preWedding),
    finalShortfall,
    extraMonthlySaving: months ? Math.ceil(finalShortfall / months) : finalShortfall,
    financingNeeded: finalShortfall,
    overLimit: Math.max(0, finalShortfall - i.creditLimit),
    maxAvailable: withGift + i.creditLimit,
    repayment: repaymentPlan(finalShortfall, { fromMonth: i.weddingMonth, startMonth: i.repaymentStart, capacity: i.repaymentMonthly, ratePct: i.ratePct }),
  }
}
