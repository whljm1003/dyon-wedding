import { describe, expect, it } from 'vitest'
import { createDefaults } from './defaults'
import { syncHomeItem } from './home'
import { monthPlan } from './plan'

describe('대시보드 이번 달 묶음: 신혼집 자기부담금', () => {
  const doc = () => {
    const d = createDefaults()
    d.homeFund = { ...d.homeFund, deposit: 120_000_000, ownShare: 20_000_000, loanExpected: 100_000_000, ownShareHolder: 'groom', ownShareReady: true }
    syncHomeItem(d)
    return d
  }
  it('날짜가 없으면 자기부담금을 쓸 돈에 띄우지 않고 할 일 "날짜 넣기"만', () => {
    const p = monthPlan(doc(), '2026-12', '2026-12-11')
    expect(p.spend.some((e) => e.item.linked)).toBe(false)
    expect(p.todo[0]).toEqual({ type: 'homeDates' })
  })
  it('날짜를 넣으면 그 달 쓸 돈에 결제로 나오고 "날짜 넣기"는 사라진다', () => {
    const d = doc()
    Object.assign(d.homeFund, { contractAmount: 12_000_000, contractDate: '2026-12-20', balanceDate: '2027-02-26' })
    syncHomeItem(d)
    const p = monthPlan(d, '2026-12', '2026-12-11')
    expect(p.spend.filter((e) => e.item.linked).map((e) => e.type === 'payment' && e.payment.amount)).toEqual([12_000_000])
    expect(p.todo.some((e) => e.type === 'homeDates')).toBe(false)
  })
})
