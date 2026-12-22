import { addMonths, monthOf, monthRange, lastOf } from '../months'
import { isBlank, won } from '../money'
import type { FinanceData, WonOrBlank } from '../types'

export function savingMonths(f: FinanceData): string[] {
  const n = Number(f.savingMonths) || 0
  if (!f.savingStart || n <= 0) return []
  return monthRange(f.savingStart, addMonths(f.savingStart, n - 1))
}

const record = (f: FinanceData, month: string, personId: string) => f.savings.find((s) => s.month === month && s.personId === personId)

/** 그 달 개인 저축 목표: 월별 덮어쓰기 → 기본 월 목표 */
export function personTarget(f: FinanceData, personId: string, month: string): number {
  const r = record(f, month, personId)
  if (r && !isBlank(r.target)) return won(r.target)
  return won(f.people.find((p) => p.id === personId)?.monthlyTarget)
}

export function personActual(f: FinanceData, personId: string, month: string): WonOrBlank {
  const r = record(f, month, personId)
  return r ? r.actual : ''
}

export interface SavingRow {
  month: string
  people: { id: string; label: string; target: number; actual: WonOrBlank; used: number }[]
  target: number
  /** 실적 입력값이 있으면 실적, 없으면 목표 (전망용) */
  used: number
  /** 지난 달인데 실적이 비어 있음 */
  missing: boolean
}

export interface SavingsSummary {
  rows: SavingRow[]
  plannedTotal: number
  /** 실적을 입력한 칸의 실적 합 / 그 칸들의 목표 합 */
  actualTotal: number
  targetOfEntered: number
  rate: number
  byPerson: { id: string; label: string; planned: number; actual: number; targetOfEntered: number; rate: number }[]
  missingMonths: string[]
}

/** 이번 달 이후 한 사람이라도 실적을 입력하지 않은 저축 예정월 */
export function remainingSavingMonths(savings: SavingsSummary, month: string) {
  return savings.rows.filter(r => r.month >= month && r.people.some(p => isBlank(p.actual))).length
}

export function savingsSummary(f: FinanceData, todayMonth: string): SavingsSummary {
  const rows: SavingRow[] = savingMonths(f).map((month) => {
    const people = f.people.map((p) => {
      const target = personTarget(f, p.id, month)
      const actual = personActual(f, p.id, month)
      return { id: p.id, label: p.label, target, actual, used: isBlank(actual) ? target : won(actual) }
    })
    return {
      month, people,
      target: people.reduce((s, p) => s + p.target, 0),
      used: people.reduce((s, p) => s + p.used, 0),
      missing: month < todayMonth && people.some((p) => isBlank(p.actual)),
    }
  })
  const byPerson = f.people.map((p) => {
    let planned = 0, actual = 0, targetOfEntered = 0
    for (const r of rows) {
      const x = r.people.find((q) => q.id === p.id)!
      planned += x.target
      if (!isBlank(x.actual)) { actual += won(x.actual); targetOfEntered += x.target }
    }
    return { id: p.id, label: p.label, planned, actual, targetOfEntered, rate: targetOfEntered ? Math.round((actual / targetOfEntered) * 100) : 0 }
  })
  const actualTotal = byPerson.reduce((s, p) => s + p.actual, 0)
  const targetOfEntered = byPerson.reduce((s, p) => s + p.targetOfEntered, 0)
  return {
    rows,
    plannedTotal: rows.reduce((s, r) => s + r.target, 0),
    actualTotal, targetOfEntered,
    rate: targetOfEntered ? Math.round((actualTotal / targetOfEntered) * 100) : 0,
    byPerson,
    missingMonths: rows.filter((r) => r.missing).map((r) => r.month),
  }
}

export interface GiftSummary { simple: number; expected: number; received: number; remainingExpected: number; month: string }

/** 예상 축의금 = 하객 × 평균 × 수령 비율. 실제 수령액과 따로 관리 */
export function giftSummary(f: FinanceData): GiftSummary {
  const g = f.gift
  const simple = (Number(g.guests) || 0) * won(g.perGuest)
  const ratio = isBlank(g.ratioPct) ? 100 : Number(g.ratioPct)
  const expected = Math.round((simple * ratio) / 100)
  const received = g.received.reduce((s, x) => s + won(x.amount), 0)
  return { simple, expected, received, remainingExpected: Math.max(0, expected - received), month: monthOf(g.expectedDate || f.weddingDate) }
}

export interface SecuredRow { month: string; savings: number; gift: number; cumulative: number }

/**
 * 누적 확보 예정 자금 (요구사항 7장): 보유 자금 + 저축 목표 누적 + 축의금(수령 예정월).
 * 지출을 차감하지 않는다 — 실제 현금 잔액은 cashFlow에서 따로 계산.
 */
export function securedTimeline(f: FinanceData): SecuredRow[] {
  const gift = giftSummary(f)
  const months = savingMonths(f)
  const end = lastOf([lastOf(months) ?? f.startMonth, gift.month].filter(Boolean).sort())!
  let cum = won(f.startCash)
  const rows: SecuredRow[] = [{ month: f.startMonth, savings: 0, gift: 0, cumulative: cum }]
  for (const m of monthRange(addMonths(f.startMonth, 1), end)) {
    const savings = months.includes(m) ? f.people.reduce((s, p) => s + personTarget(f, p.id, m), 0) : 0
    const g = m === gift.month ? gift.expected : 0
    cum += savings + g
    rows.push({ month: m, savings, gift: g, cumulative: cum })
  }
  return rows
}

/** 결혼 후 월 상환 여력 = 1인 월 부담액 × 인원 */
export const repaymentCapacity = (f: FinanceData) => won(f.repayment.monthlyByPerson) * f.people.length
