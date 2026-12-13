import { describe, expect, it } from 'vitest'
import { fmtKorean, fmtManShort, fmtWon } from '../money'
import { addMonths, daysBetween, monthRange, lastOf } from '../months'
import { budgetTotals, itemAmounts, summarizeCategory } from './budget'
import { cashFlow, outflowMatchesBudget } from './cashflow'
import { currentCash, dashboard, remainingDebt } from './dashboard'
import { giftSummary, savingsSummary, securedTimeline } from './funds'
import { cashOutflows, installmentProgress, installmentSchedule, undatedRemaining, upcomingPayments } from './payments'
import { repaymentPlan, simulate } from './simulate'
import { budget, cat, finance, item, pay } from './testkit'

describe('money · months', () => {
  it('읽기 쉬운 한국어 금액', () => {
    expect(fmtKorean(230_000_000)).toBe('2억 3,000만 원')
    expect(fmtKorean(13_000_000)).toBe('1,300만 원')
    expect(fmtKorean(12_345_000)).toBe('1,234만 5,000원')
    expect(fmtKorean(300_000_000)).toBe('3억 원')
    expect(fmtKorean('')).toBe('')
  })
  it('금액은 원 단위 전체 금액으로 표시한다(약식·소수점 없음)', () => {
    expect(fmtWon(12_345_000)).toBe('12,345,000원')
    expect(fmtWon(98_765_000)).toBe('98,765,000원')
    expect(fmtWon(309_000)).toBe('309,000원')
    expect(fmtWon(9_000)).toBe('9,000원')
    expect(fmtWon(0)).toBe('0원')
    expect(fmtWon(-7_654_000)).toBe('−7,654,000원')
    expect(fmtWon(10_012_340_000)).toBe('10,012,340,000원')
    expect(fmtWon('')).toBe('—')
    for (const n of [12_345_000, 309_000, -7_654_000]) expect(fmtWon(n)).not.toMatch(/\.|만/)
  })
  it('그래프 좁은 라벨만 만 원 단위 정수(반올림, 소수점 없음)', () => {
    expect(fmtManShort(23_000_000)).toBe('2,300')
    expect(fmtManShort(309_000)).toBe('31')
    expect(fmtManShort(-7_654_000)).toBe('−765')
    expect(fmtManShort(12_345_000)).toBe('1,235')
    expect(fmtManShort(0)).toBe('0')
  })
  it('월 연산은 해를 넘긴다', () => {
    expect(addMonths('2030-11', 3)).toBe('2031-02')
    expect(monthRange('2030-11', '2031-01')).toEqual(['2030-11', '2030-12', '2031-01'])
    expect(daysBetween('2030-12-30', '2031-01-02')).toBe(3)
  })
})

describe('예산 합계', () => {
  it('금액은 계약 → 견적 → 목표 순으로 쓴다', () => {
    expect(itemAmounts(item('a', { target: 100, estimate: 200, contract: 300 })).base).toBe(300)
    expect(itemAmounts(item('a', { target: 100, estimate: 200 })).base).toBe(200)
    expect(itemAmounts(item('a', { target: 100 })).base).toBe(100)
  })
  it('이미 지급한 계약금은 남은 결제 금액에서 뺀다', () => {
    const a = itemAmounts(item('venue', { contract: 10_000_000, payments: [pay({ kind: '계약금', amount: 1_000_000, paid: true })] }))
    expect(a.paid).toBe(1_000_000)
    expect(a.remaining).toBe(9_000_000)
    expect(a.confirmed).toBe(true)
  })
  it('본식 계약 포함 항목은 합계에서 빠진다', () => {
    const a = itemAmounts(item('snap', { target: 400_000, coveredByVenue: true }))
    expect(a.effective).toBe(0)
    expect(a.bucket).toBe('excluded')
  })
  it('미정 항목은 금액 없이 남고 합계는 0, 금액을 넣으면 합산된다', () => {
    expect(itemAmounts(item('x', { undecided: true })).bucket).toBe('undecided')
    const b = itemAmounts(item('x', { undecided: true, estimate: 300_000 }))
    expect(b.effective).toBe(300_000)
    expect(b.bucket).toBe('unconfirmed')
  })
  it('대분류 초과 여부와 확정/미확정 합계', () => {
    const s = summarizeCategory(cat('c1', { adjusted: 1_000_000 }), [
      item('a', { contract: 800_000 }),
      item('b', { target: 300_000 }),
      item('c', { undecided: true }),
    ])
    expect(s.expected).toBe(1_100_000)
    expect(s.over).toBe(100_000)
    expect(s.confirmedSum).toBe(800_000)
    expect(s.unconfirmedSum).toBe(300_000)
    expect(s.undecidedCount).toBe(1)
  })
  it('목표 예산 − 조정 예산 합 = 미배분 여유, 비중(%)', () => {
    const t = budgetTotals(budget(
      [item('a', { target: 600, categoryId: 'c1' }), item('b', { target: 400, categoryId: 'c2' })],
      [cat('c1', { adjusted: 600, saving: 600, base: 700 }), cat('c2', { adjusted: 400, saving: 400, base: 500 })],
      { targetTotal: 1100 },
    ))
    expect(t.unallocated).toBe(100)
    expect(t.saving).toBe(1000)
    expect(t.base).toBe(1200)
    expect(t.shares.map((s) => s.pct)).toEqual([60, 40])
  })
})

describe('결제·할부', () => {
  it('날짜 없는 남은 결제: 확정 항목만, 예정일 있는 미결제 금액은 빼고', () => {
    const b = budget([
      item('venue', { contract: 15_000_000, payments: [pay({ kind: '계약금', amount: 500_000, paid: true, paidDate: '2030-01-10' }), pay({ id: 'b', kind: '잔금', amount: 3_000_000, dueDate: '2030-08-01' })] }),
      item('est', { estimate: 4_000_000 }), // 미확정 견적은 빼고
      item('done', { contract: 1_000_000, payments: [pay({ amount: 1_000_000, paid: true, paidDate: '2030-01-10' })] }),
    ])
    const r = undatedRemaining(b)
    expect(r.map((x) => [x.item.id, x.amount])).toEqual([['venue', 11_500_000]])
    expect(r[0].kind).toBe('남은 금액')
  })
  it('할부는 정수로 나누고 나머지는 첫 달에 더한다', () => {
    const s = installmentSchedule(5_000_000, 3, '2030-04')
    expect(s.map((x) => x.amount)).toEqual([1_666_668, 1_666_666, 1_666_666])
    expect(s.map((x) => x.month)).toEqual(['2030-04', '2030-05', '2030-06'])
  })
  it('할부 총액과 월 납부액을 중복 합산하지 않는다', () => {
    const b = budget([item('tv', { contract: 6_000_000, payments: [pay({ amount: 6_000_000, paid: true, paidDate: '2030-04-10', plan: '할부', months: 10 })] })])
    const f = finance()
    const outs = cashOutflows(b, { weddingDate: f.weddingDate, startMonth: f.startMonth })
    expect(outs).toHaveLength(10)
    expect(outs.every((o) => o.amount === 600_000)).toBe(true)
    expect(budgetTotals(b).expected).toBe(6_000_000) // 지출은 총액 한 번
    expect(budgetTotals(b).paid).toBe(6_000_000)
    expect(outflowMatchesBudget(b, f)).toBe(true) // 현금 유출 합 = 지출 합
    expect(installmentProgress(b.items[0].payments[0], '2030-06')).toMatchObject({ paidSoFar: 1_800_000, left: 4_200_000 })
  })
  it('기준월 이전에 낸 결제는 보유 자금에 반영된 것으로 보고, 안 낸 연체분은 첫 달로 미룬다', () => {
    const b = budget([
      item('a', { contract: 1_000_000, payments: [pay({ amount: 300_000, paid: true, paidDate: '2030-01-15' }), pay({ amount: 700_000, dueDate: '2030-01-31' })] }),
      item('b', { contract: 500_000, payments: [pay({ amount: 500_000, paid: true })] }), // 날짜 없는 완료 건
    ])
    const outs = cashOutflows(b, { weddingDate: '2030-10-03', startMonth: '2030-02' })
    expect(outs).toEqual([expect.objectContaining({ month: '2030-03', amount: 700_000, paid: false })])
  })
  it('결제 일정이 없는 남은 금액은 결혼식 달 지급으로 가정한다', () => {
    const b = budget([item('a', { estimate: 2_000_000, payments: [pay({ amount: 500_000, dueDate: '2030-05-01' })] })])
    const outs = cashOutflows(b, { weddingDate: '2030-10-03', startMonth: '2030-02' })
    expect(outs.map((o) => [o.month, o.amount, o.assumed])).toEqual([['2030-05', 500_000, false], ['2030-10', 1_500_000, true]])
  })
  it('30일 이내·기한 지난 미결제 목록', () => {
    const b = budget([item('a', { payments: [
      pay({ id: 'late', amount: 1, dueDate: '2030-03-01' }),
      pay({ id: 'soon', amount: 1, dueDate: '2030-03-25' }),
      pay({ id: 'far', amount: 1, dueDate: '2030-06-01' }),
      pay({ id: 'done', amount: 1, dueDate: '2030-03-02', paid: true }),
    ] })])
    expect(upcomingPayments(b, '2030-03-10').map((x) => x.payment.id)).toEqual(['late', 'soon'])
  })
})

describe('자금', () => {
  it('누적 확보 예정 자금은 지출을 빼지 않는다 (7장)', () => {
    const f = finance()
    const rows = securedTimeline(f)
    expect(rows.map((r) => r.cumulative)).toEqual([3_000_000, 4_500_000, 6_000_000, 7_500_000, 9_000_000, 10_500_000, 12_000_000, 12_000_000, 16_800_000])
    expect(lastOf(rows)!.month).toBe('2030-10')
  })
  it('예상 축의금과 실제 수령액을 구분한다', () => {
    const f = finance({ gift: { ...finance().gift, received: [{ id: 'r', date: '2030-10-03', amount: 1_000_000, notes: '' }] } })
    expect(giftSummary(f)).toMatchObject({ simple: 6_000_000, expected: 4_800_000, received: 1_000_000, remainingExpected: 3_800_000 })
  })
  it('저축 달성률은 실적을 입력한 칸 기준, 지난 달 미입력은 표시', () => {
    const f = finance({ savings: [
      { month: '2030-03', personId: 'groom', actual: 600_000 },
      { month: '2030-03', personId: 'bride', actual: 450_000 },
    ] })
    const s = savingsSummary(f, '2030-05')
    expect(s.rate).toBe(70) // 1,050,000 / 1,500,000
    expect(s.byPerson.map((p) => p.rate)).toEqual([100, 50])
    expect(s.missingMonths).toEqual(['2030-04'])
    expect(s.rows[0].used).toBe(1_050_000) // 실적 우선
    expect(s.rows[1].used).toBe(1_500_000) // 미입력은 목표로 전망
  })
})

describe('현금흐름', () => {
  const bigSpend = (amount: number) => budget([item('all', { estimate: amount })])

  it('축의금은 수령 예정월 전 잔액에 넣지 않고, 같은 달은 결제를 먼저 뺀다', () => {
    const r = cashFlow(bigSpend(20_000_000), finance())
    const aug = r.rows.find((x) => x.month === '2030-08')!
    expect(aug.gift).toBe(0)
    expect(aug.closing).toBe(12_000_000)
    const oct = r.rows.find((x) => x.month === '2030-10')!
    expect(oct.beforeGift).toBe(12_000_000 - 20_000_000)
    expect(oct.gift).toBe(4_800_000)
    expect(oct.closing).toBe(-3_200_000)
    expect(r.preGiftShortfall).toBe(8_000_000)
    expect(r.finalShortfall).toBe(3_200_000)
  })
  it('결혼 후 월 상환 여력으로 부족분을 갚아 완료월을 낸다', () => {
    const r = cashFlow(bigSpend(20_000_000), finance())
    expect(r.rows.filter((x) => x.month >= '2030-10').map((x) => [x.month, x.contrib, x.debt])).toEqual([
      ['2030-10', 0, 3_200_000],
      ['2030-11', 1_500_000, 1_700_000],
      ['2030-12', 1_500_000, 200_000],
      ['2031-01', 200_000, 0],
      ['2031-02', 0, 0],
      ['2031-03', 0, 0],
    ])
    expect(r.debtAtWedding).toBe(3_200_000)
    expect(r.overLimit).toBe(200_000)
    expect(r.payoffMonth).toBe('2031-01')
  })
  it('대출 한도는 현금에 넣지 않고, 실행한 대출만 실행월에 들어온다', () => {
    const a = cashFlow(bigSpend(20_000_000), finance({ credit: { limit: 99_000_000, loans: [] } }))
    const b = cashFlow(bigSpend(20_000_000), finance())
    expect(a.rows.map((r) => r.closing)).toEqual(b.rows.map((r) => r.closing))
    const c = cashFlow(bigSpend(20_000_000), finance({ credit: { limit: 3_000_000, loans: [
      { id: 'l', name: '신용대출', principal: 3_200_000, ratePct: '', executedDate: '2030-10-01', repayments: [], notes: '' },
    ] } }))
    const oct = c.rows.find((x) => x.month === '2030-10')!
    expect(oct.loanIn).toBe(3_200_000)
    expect(oct.closing).toBe(0)
    expect(oct.loanOutstanding).toBe(3_200_000)
    expect(c.payoffMonth).toBe('2031-01')
  })
  it('결혼 후 남는 할부는 부채로 잡는다 (D8: 결혼식 시점 남은 금액 기준)', () => {
    const b = budget([item('tv', { contract: 1_200_000, payments: [pay({ amount: 1_200_000, paid: true, paidDate: '2030-08-01', plan: '할부', months: 6 })] })])
    const r = cashFlow(b, finance())
    expect(r.debtAtWedding).toBe(200_000 * 3) // 8월~다음 해 1월 6회 중 11·12·1월 3회분
  })
})

describe('시뮬레이션', () => {
  const base = {
    targetTotal: 20_000_000, startCash: 3_000_000, groomMonthly: 600_000, brideMonthly: 900_000, savingMonths: 6,
    guests: 120, perGuest: 50_000, ratioPct: 80, creditLimit: 3_000_000, repaymentMonthly: 1_500_000,
    repaymentStart: '2030-11', weddingMonth: '2030-10',
  }
  it('입력 9개 → 결과', () => {
    const r = simulate(base)
    expect(r).toMatchObject({
      savingsTotal: 9_000_000, preWedding: 12_000_000, gift: 4_800_000, withGift: 16_800_000,
      preGiftShortfallWorst: 8_000_000, finalShortfall: 3_200_000, extraMonthlySaving: 533_334,
      financingNeeded: 3_200_000, overLimit: 200_000, maxAvailable: 19_800_000,
    })
    expect(r.repayment.rows.map((x) => [x.month, x.payment, x.remaining])).toEqual([
      ['2030-10', 0, 3_200_000], ['2030-11', 1_500_000, 1_700_000], ['2030-12', 1_500_000, 200_000], ['2031-01', 200_000, 0],
    ])
    expect(r.repayment.endMonth).toBe('2031-01')
  })
  it('부족이 없으면 상환 계획 없음', () => {
    const r = simulate({ ...base, targetTotal: 16_000_000 })
    expect(r.finalShortfall).toBe(0)
    expect(r.repayment.endMonth).toBeNull()
  })
  it('이자율이 있으면 이자를 먼저 낸다', () => {
    const p = repaymentPlan(1_200_000, { fromMonth: '2030-10', startMonth: '2030-11', capacity: 1_000_000, ratePct: 12 })
    expect(p.rows.map((x) => [x.interest, x.payment, x.remaining])).toEqual([[0, 0, 1_200_000], [12_000, 1_000_000, 212_000], [2_120, 214_120, 0]])
  })
})

describe('대시보드', () => {
  it('현재 현금은 실적만 반영하고 예상값(목표 저축·예상 축의금)은 넣지 않는다', () => {
    const f = finance({ savings: [{ month: '2030-03', personId: 'groom', actual: 600_000 }] })
    const b = budget([item('a', { contract: 2_000_000, payments: [pay({ amount: 500_000, paid: true, paidDate: '2030-03-05' }), pay({ amount: 1_500_000, dueDate: '2030-09-01' })] })])
    expect(currentCash(b, f, '2030-04-01')).toBe(3_000_000 + 600_000 - 500_000)
    const d = dashboard(b, f, '2030-04-01')
    expect(d.spentToDate).toBe(500_000)
    expect(d.totals.remaining).toBe(1_500_000)
    expect(d.dday).toBe(185)
  })
  it('남은 대출·할부', () => {
    const f = finance({ credit: { limit: 0, loans: [{ id: 'l', name: '', principal: 1_000_000, ratePct: '', executedDate: '2030-09-01', notes: '', repayments: [{ id: 'r', date: '2030-11-01', amount: 400_000, notes: '' }] }] } })
    const b = budget([item('tv', { contract: 600_000, payments: [pay({ amount: 600_000, paid: true, paidDate: '2030-10-01', plan: '할부', months: 3 })] })])
    expect(remainingDebt(b, f, '2030-11-15')).toEqual({ loans: 600_000, installments: 200_000, total: 800_000 })
  })
})
