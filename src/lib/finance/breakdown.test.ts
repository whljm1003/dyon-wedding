import { describe, expect, it } from 'vitest'
import { fundsBreakdown, preGiftBasis, toPayBreakdown } from './breakdown'
import { cashFlow } from './cashflow'
import { budget, cat, finance, item, pay } from './testkit'

/** 계약 항목 1개(계약금 낸 뒤 잔금 날짜 미정) + 계약 전 항목 3개(대분류 2개) */
function sample() {
  const b = budget([
    item('hall', { categoryId: 'c1', name: '예식장', contract: 5_000_000, payments: [
      pay({ kind: '계약금', amount: 1_000_000, paid: true, paidDate: '2030-01-10' }),
      pay({ kind: '잔금', amount: 4_000_000 }),
    ] }),
    item('ring', { categoryId: 'c2', name: '반지', target: 800_000 }),
    item('hanbok', { categoryId: 'c2', name: '한복', estimate: 400_000 }),
    item('trip', { categoryId: 'c3', name: '여행', target: 2_000_000, payments: [pay({ kind: '계약금', amount: 500_000, dueDate: '2030-04-01' })] }),
    item('inc', { categoryId: 'c1', name: '본식 포함', target: 300_000, coveredByVenue: true }),
  ], [cat('c1', { name: '본식' }), cat('c2', { name: '예물' }), cat('c3', { name: '신혼여행' })])
  return { b, f: finance() }
}

describe('머리 숫자 ⓘ 내역: 합계가 머리 숫자와 같다', () => {
  it('앞으로 낼 돈 = 계약한 항목의 남은 돈 + 아직 계약 전', () => {
    const { b, f } = sample()
    const flow = cashFlow(b, f, '2030-02')
    const r = toPayBreakdown(b, f)
    expect(r.total).toBe(flow.totalOutflow)
    expect(r.contracted.total + r.open.total).toBe(flow.totalOutflow)
    expect(r.contracted.lines).toEqual([{ key: 'hall', name: '예식장 잔금', amount: 4_000_000 }])
    // 계약 전은 대분류별, 큰 순서
    expect(r.open.lines.map((x) => [x.name, x.amount])).toEqual([['신혼여행', 2_000_000], ['예물', 1_200_000]])
  })

  it('마련할 돈 = 가진 돈 + 저축 + 축의금, 대출은 참고로만', () => {
    const f = finance({ credit: { limit: 3_000_000, loans: [{ id: 'l1', name: '대출', principal: 1_000_000, executedDate: '2030-05-02', ratePct: 0, repayments: [], notes: '' }] } })
    const flow = cashFlow(budget([]), f, '2030-02')
    const r = fundsBreakdown(f, flow, '2030-02')
    expect(r.startCash + r.savings.total + r.gift.total).toBe(flow.ownFunds)
    expect(r.total).toBe(flow.ownFunds)
    expect(r.savings).toMatchObject({ total: 9_000_000, first: '2030-03', last: '2030-08', monthly: 1_500_000, future: true })
    expect(r.gift).toMatchObject({ total: 4_800_000, received: 0, expectedPart: 4_800_000, guests: 120, perGuest: 50_000, ratioPct: 80 })
    expect(r.loans).toBe(1_000_000)
  })

  it('받은 축의금이 있으면 받은 것과 남은 예상으로 나뉘고 합은 그대로', () => {
    const f = finance({ gift: { guests: 120, perGuest: 50_000, ratioPct: 80, expectedDate: '2030-10-03', received: [{ id: 'g1', date: '2030-10-03', amount: 1_000_000, notes: '' }] } })
    const flow = cashFlow(budget([]), f, '2030-02')
    const r = fundsBreakdown(f, flow, '2030-02')
    expect(r.gift.received).toBe(1_000_000)
    expect(r.gift.received + r.gift.expectedPart).toBe(r.gift.total)
    expect(r.startCash + r.savings.total + r.gift.total).toBe(flow.ownFunds)
  })

  it('축의금 받기 전 부족: 모인 돈 − 그 달까지 낼 돈 = 최저 잔액', () => {
    const b = budget([item('big', { contract: 20_000_000, payments: [pay({ kind: '잔금', amount: 20_000_000, dueDate: '2030-09-20' })] })])
    const flow = cashFlow(b, finance(), '2030-02')
    const basis = preGiftBasis(flow)!
    expect(flow.preGiftShortfall).toBeGreaterThan(0)
    expect(basis.gathered - basis.paidOut).toBe(-flow.preGiftShortfall)
    expect(preGiftBasis(cashFlow(budget([]), finance(), '2030-02'))).toBeNull()
  })
})
