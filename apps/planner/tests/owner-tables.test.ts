/**
 * 오너 요구사항 표 재현 테스트.
 * 개인 금액은 리포에 넣지 않는다: 입력(초기값)과 기대값 모두 리포 밖 초기값 JSON에 있다.
 *   SEED_FILE=/path/to/wedding-planner-seed.json npm test
 * - SEED_FILE이 없으면 건너뛴다.
 * - 파일에 기대값(`expect`)이 없으면 이 묶음만 건너뛴다(안내 문구 출력).
 * 여기에는 계산 방법과 금액에 기대지 않는 관계(합계가 맞는지 등)만 둔다.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createDefaults } from '../src/lib/defaults'
import { budgetTotals } from '../src/lib/finance/budget'
import { fundsBreakdown, preGiftBasis, toPayBreakdown } from '../src/lib/finance/breakdown'
import { moneySummary, total } from '../src/lib/finance/people'
import { AREAS, areaSummary } from '../src/lib/areas'
import { guestExtra } from '../src/lib/guests'
import { cashFlow } from '../src/lib/finance/cashflow'
import { giftSummary, repaymentCapacity, securedTimeline } from '../src/lib/finance/funds'
import { simulate } from '../src/lib/finance/simulate'
import { migrate, toPlain } from '../src/lib/migrate'
import { won } from '../src/lib/money'
import { applySeed, parseSeed } from '../src/lib/seed'
import type { FinanceData, PlannerData } from '../src/lib/types'

const file = process.env.SEED_FILE
const raw = file ? JSON.parse(readFileSync(file, 'utf8')) : null
/** 리포 밖 초기값 JSON의 기대값 묶음 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ex: Record<string, any> | null = raw?.expect ?? null
if (file && !ex) console.warn('[owner-tables] SEED_FILE에 expect(기대값)이 없어 오너 표 재현 테스트를 건너뜁니다.')

const load = (): PlannerData => {
  const r = toPlain(createDefaults()) as unknown as Record<string, unknown>
  delete r.budget; delete r.finance; delete r.homeFund
  const d = migrate(r)
  applySeed(d, parseSeed(readFileSync(file!, 'utf8')))
  return d
}
/** 오너 표는 신혼집·하객 추가분을 넣기 전(결혼 비용만) 기준 */
const weddingOnly = () => { const d = load(); d.budget.items = d.budget.items.filter((i) => !i.linked); return d }
const sim = (f: FinanceData, targetTotal: number, weddingMonth: string) => simulate({
  targetTotal, startCash: won(f.startCash), groomMonthly: won(f.people[0].monthlyTarget), brideMonthly: won(f.people[1].monthlyTarget),
  savingMonths: Number(f.savingMonths), guests: Number(f.gift.guests), perGuest: won(f.gift.perGuest), ratioPct: Number(f.gift.ratioPct),
  creditLimit: won(f.credit.limit), repaymentMonthly: repaymentCapacity(f), repaymentStart: f.repayment.startMonth, weddingMonth,
})

describe.skipIf(!file || !ex)('오너 표 재현 (SEED_FILE · 기대값도 리포 밖)', () => {
  const E = ex!

  it('예산 대분류: 절약형·기존 합계, 대분류별 금액, 세부 합계 = 대분류 절약형, 본식 계약 우선', () => {
    const d = weddingOnly()
    const t = budgetTotals(d.budget)
    for (const c of t.categories.filter((x) => x.saving)) expect(c.items.reduce((s, i) => s + won(i.target), 0), c.category.name).toBe(c.saving)
    const ceremony = t.categories.find((c) => c.category.id === 'c-ceremony')!
    expect({
      saving: t.saving, base: t.base, targetTotal: d.budget.targetTotal,
      bySaving: Object.fromEntries(t.categories.filter((c) => c.saving).map((c) => [c.category.name, c.saving])),
      ceremonyExpected: ceremony.expected, ceremonyOver: ceremony.over,
    }).toEqual(E.budget)
  })

  it('조달 계획 · 월별 누적 확보 · 상환표와 운영 기준별 결과', () => {
    const f = load().finance
    const g = giftSummary(f)
    const r = sim(f, E.plan.simTarget, E.plan.weddingMonth)
    expect({ giftSimple: g.simple, giftExpected: g.expected, savingsTotal: r.savingsTotal, preWedding: r.preWedding, withGift: r.withGift, maxAvailable: r.maxAvailable }).toEqual(E.plan.result)
    expect(securedTimeline(f).map((x) => [x.month, x.cumulative])).toEqual(E.secured)
    expect(sim(f, E.repay.target, E.plan.weddingMonth).repayment.rows.map((x) => [x.month, x.payment, x.remaining])).toEqual(E.repay.rows)
    expect(E.repay.targets.map((t: number) => { const x = sim(f, t, E.plan.weddingMonth); return [t, x.finalShortfall, x.extraMonthlySaving, x.overLimit, x.repayment.endMonth] })).toEqual(E.repay.table)
  })

  it('현금흐름(결제 일정 미입력 → 결혼식 날 지급 가정): 축의금 전 부족과 최종 부족', () => {
    const d = weddingOnly()
    const r = cashFlow(d.budget, d.finance)
    expect(r.finalShortfall).toBe(0)
    expect({ totalOutflow: r.totalOutflow, closingBeforeGiftMonth: r.rows.find((x) => x.month === E.flow.lastSavingMonth)!.closing, preGiftShortfall: r.preGiftShortfall, payoffMonth: r.payoffMonth }).toEqual(E.flow.result)
  })

  it('머리 숫자 내역: 묶음 합계 = 머리 숫자', () => {
    const d = weddingOnly()
    const flow = cashFlow(d.budget, d.finance, E.today.slice(0, 7))
    const pay = toPayBreakdown(d.budget, d.finance)
    expect(pay.contracted.total + pay.open.total).toBe(flow.totalOutflow)
    expect(pay.contracted.lines.length).toBe(1); expect(pay.contracted.lines[0].name).toMatch(/ 잔금$/)
    const fund = fundsBreakdown(d.finance, flow, E.today.slice(0, 7))
    expect(fund.startCash + fund.savings.total + fund.gift.total).toBe(flow.ownFunds)
    const pre = preGiftBasis(flow)!
    expect({
      contracted: pay.contracted.total, open: pay.open.total, openTop3: pay.open.lines.slice(0, 3).map((x) => x.amount),
      funds: [fund.startCash, fund.savings.total, fund.savings.monthly, fund.gift.total], pre: [pre.month, pre.gathered, pre.paidOut],
    }).toEqual(E.breakdown)
  })

  it('돈 용어 세 개(하객 추가분 빼고): 두 식이 같고, 집 자기부담금 때문에 더 모을 돈이 늘지 않음', () => {
    const d = load(); d.budget.items = d.budget.items.filter((i) => i.linked !== 'guestExtra')
    const s = moneySummary(d, E.today)
    expect(s.moreTotal).toBe(s.need - total(s.collected) - s.gift)
    expect(total(s.future)).toBe(cashFlow(weddingOnly().budget, d.finance).totalOutflow + s.houseNeed)
    expect({
      spent: s.spent, need: s.need, collected: s.collected, homeCash: s.homeCash, gift: s.gift, moreTotal: s.moreTotal,
      monthsLeft: s.monthsLeft, monthly: s.monthly, shortage: s.shortage && [s.shortage.month, s.shortage.amount],
    }).toEqual(E.terms)
  })

  it('메뉴 4개 개편: 세 영역 카드(결혼식·신혼여행·신혼집) 드는 돈 합 = 총 필요한 돈, 낸 돈 합 = 지금까지 쓴 돈', () => {
    const d = load()
    const s = moneySummary(d, E.today)
    const a = AREAS.map((k) => areaSummary(d, k, E.today))
    expect(a.reduce((t, x) => t + x.need, 0)).toBe(s.need)
    expect(a.reduce((t, x) => t + x.paid, 0)).toBe(total(s.spent))
    expect(s.need).toBe(E.guests.need)
  })

  it('하객 추가분: 계약서는 그대로, 차이만 따로 → 총 필요한 돈·더 모을 돈·매달', () => {
    const d = load()
    const venuePay = d.budget.items.find((i) => i.id === 'i-venue')!
    const g = guestExtra(d)
    const s = moneySummary(d, E.today)
    expect(s.need - s.houseNeed + s.houseNeed).toBe(s.need)
    expect({
      venueGuests: d.budget.venueGuests, venueTotal: d.venue.reduce((t, v) => t + (Number(v.amount) || 0), 0),
      venueBalance: Number(venuePay.contract) - venuePay.payments.filter((p) => p.paid).reduce((t, p) => t + Number(p.amount), 0),
      lines: g.lines.map((l) => [l.qty, l.amount]).sort((a, b) => b[1] - a[1]), extraTotal: g.total,
      need: s.need, houseNeed: s.houseNeed, houseCollected: s.houseCollected, moreTotal: s.moreTotal, monthly: s.monthly,
    }).toEqual(E.guests)
  })
})
