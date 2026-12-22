import { describe, expect, it } from 'vitest'
import { createDefaults } from '../defaults'
import { homeItem, syncHomeItem } from '../home'
import type { PlannerData } from '../types'
import { applyWithCashAdjust } from './cashAdjust'
import { moneySummary, monthsLeft, perMonth, saveState, splitByPayer, startCashSplit, total } from './people'
import { budget, cat, finance, item, pay } from './testkit'

/** 기준 달 2030-02, 가진 돈 300만, 계약 500만 항목(계약금 100만 신랑이 2030-02에 냄) + 계약 전 200만, 결혼 2030-10 */
function doc(): PlannerData {
  const d = createDefaults()
  d.finance = finance({ startCash: 2_000_000, startCashByPerson: { groom: 1_000_000, bride: 1_000_000 } })
  d.budget = budget([
    item('hall', { contract: 5_000_000, payments: [pay({ id: 'dep', kind: '계약금', amount: 1_000_000, paid: true, paidDate: '2030-02-05', paidBy: 'groom' })] }),
    item('ring', { target: 2_000_000 }),
  ], [cat('c1')])
  d.homeFund = { ...d.homeFund, deposit: '', ownShare: '', loanExpected: '' }
  return d
}
const T = '2030-03-15'

describe('돈 용어 세 개: 총 필요한 돈 · 모은 돈 · 더 모을 돈', () => {
  it('총 필요한 돈 = 쓴 돈 + 앞으로 쓸 돈, 모은 돈 = 가진 돈 + 쓴 돈', () => {
    const s = moneySummary(doc(), T)
    expect(total(s.spent)).toBe(1_000_000)
    expect(s.spent).toEqual({ groom: 1_000_000, bride: 0 })
    expect(total(s.future)).toBe(6_000_000)
    expect(s.need).toBe(7_000_000)
    expect(s.collected).toEqual({ groom: 2_000_000, bride: 1_000_000 })
  })

  it('더 모을 돈: 총 필요 − 모은 돈 − 축의금 예상 = 앞으로 쓸 돈 − 가진 돈 − 축의금 예상', () => {
    const d = doc()
    d.budget.items.push(item('big', { target: 10_000_000 }))
    const s = moneySummary(d, T)
    const a = s.need - total(s.collected) - s.gift
    const b = total(s.future) - total(s.cash) - total(s.homeCash) - s.gift
    expect(a).toBe(b)
    expect(s.moreTotal).toBe(a)
    expect(total(s.more)).toBe(a)
  })

  it('저축을 기록하면 그 사람의 가진 돈·모은 돈이 늘고 더 모을 돈이 준다(기준 달 기록도 포함)', () => {
    const d = doc(); d.budget.items.push(item('big', { target: 10_000_000 }))
    const before = moneySummary(d, T)
    d.finance.savings.push({ month: '2030-02', personId: 'bride', actual: 1_000_000 })
    const after = moneySummary(d, T)
    expect(after.cash.bride - before.cash.bride).toBe(1_000_000)
    expect(total(after.collected) - total(before.collected)).toBe(1_000_000)
    expect(before.moreTotal - after.moreTotal).toBe(1_000_000)
  })

  it('신랑이 결제를 냈어요: 쓴 돈·신랑 가진 돈이 바뀌고 모은 돈(누적)은 그대로', () => {
    const d = doc()
    d.budget.items[1].payments.push(pay({ id: 'r1', kind: '계약금', amount: 300_000, dueDate: '2030-03-10' }))
    const before = moneySummary(d, T)
    applyWithCashAdjust(d, (x) => { const p = x.budget.items[1].payments[0]; p.paid = true; p.paidDate = '2030-03-10'; p.paidBy = 'groom' })
    const after = moneySummary(d, T)
    expect(total(after.spent) - total(before.spent)).toBe(300_000)
    expect(before.cash.groom - after.cash.groom).toBe(300_000)
    expect(after.cash.bride).toBe(before.cash.bride)
    expect(total(after.collected)).toBe(total(before.collected))
  })

  it('기준 달 안에 낸 결제는 가진 돈 칸에서 낸 사람 몫만 뺀다(A2)', () => {
    const d = doc()
    d.budget.items[1].payments.push(pay({ id: 'r1', kind: '계약금', amount: 400_000, dueDate: '2030-02-10' }))
    applyWithCashAdjust(d, (x) => { const p = x.budget.items[1].payments[0]; p.paid = true; p.paidDate = '2030-02-11'; p.paidBy = 'bride' })
    expect(d.finance.startCash).toBe(1_600_000)
    expect(d.finance.startCashByPerson).toEqual({ groom: 1_000_000, bride: 600_000 })
  })

  it('나누는 비율과 매달 얼마(1,000원 올림)', () => {
    const d = doc(); d.budget.items.push(item('big', { target: 10_000_000 })); d.finance.groomSharePct = 60
    const s = moneySummary(d, T)
    expect(s.more.groom).toBe(Math.round(s.moreTotal * 0.6))
    expect(s.monthsLeft).toBe(6) // 2030-03 ~ 2030-08
    expect(s.monthly.groom).toBe(perMonth(s.more.groom, 6))
    expect(perMonth(1_000_001, 3)).toBe(334_000)
  })
})

describe('남은 달 수 정의(고정)', () => {
  it('다음 달부터 결혼식 전달까지(2026년 12월이면 2027년 1~8월 = 8달), 마지막 달은 1, 결혼식 달·지난 뒤는 0', () => {
    expect(monthsLeft('2026-12', '2027-09-11')).toBe(8)
    expect(monthsLeft('2027-07', '2027-09-11')).toBe(1)
    expect(monthsLeft('2027-08', '2027-09-11')).toBe(1)
    expect(monthsLeft('2027-09', '2027-09-11')).toBe(0)
    expect(monthsLeft('2027-10', '2027-09-11')).toBe(0)
  })
})

describe('신랑·신부 나눔', () => {
  it('같이·미입력은 반반, 홀수 1원은 신랑', () => {
    expect(splitByPayer(1_001)).toEqual({ groom: 501, bride: 500 })
    expect(splitByPayer(500, 'bride')).toEqual({ groom: 0, bride: 500 })
  })
  it('처음 가진 돈: 두 칸이 비면 합계를 반반, 넣으면 두 칸', () => {
    expect(startCashSplit(finance({ startCash: 4_000_000 }))).toMatchObject({ groom: 2_000_000, bride: 2_000_000, byPerson: false })
    expect(startCashSplit(finance({ startCash: 4_000_000, startCashByPerson: { groom: 2_400_000, bride: 1_600_000 } }))).toMatchObject({ groom: 2_400_000, bride: 1_600_000, byPerson: true })
  })
  it('저축 칸 상태: 지난 달만 판정, 이번 달은 진행 중', () => {
    expect(saveState(1_000_000, 1_000_000, '2030-01', '2030-03')).toBe('done')
    expect(saveState(1_000_000, 500_000, '2030-01', '2030-03')).toBe('partial')
    expect(saveState(1_000_000, '', '2030-01', '2030-03')).toBe('none')
    expect(saveState(1_000_000, '', '2030-03', '2030-03')).toBe('progress')
    expect(saveState(1_000_000, '', '2030-05', '2030-03')).toBe('planned')
  })
})

describe('신혼집 자기부담금', () => {
  const big = () => { const d = doc(); d.budget.items.push(item('big', { target: 10_000_000 })); return d }
  const withHome = (ready: boolean) => {
    const d = big()
    d.homeFund = { ...d.homeFund, deposit: 120_000_000, ownShare: 20_000_000, loanExpected: 100_000_000, ownShareHolder: 'groom', ownShareReady: ready }
    syncHomeItem(d)
    return d
  }
  it('예산에 집 항목이 생기고 총 필요한 돈에 들어가지만, 마련해 두었으면 더 모을 돈은 늘지 않는다', () => {
    const base = moneySummary(big(), T)
    expect(base.moreTotal).toBeGreaterThan(0)
    const s = moneySummary(withHome(true), T)
    expect(homeItem(withHome(true))?.target).toBe(20_000_000)
    expect(s.need - base.need).toBe(20_000_000)
    expect(s.homeCash).toEqual({ groom: 20_000_000, bride: 0 })
    expect(s.collected.groom - base.collected.groom).toBe(20_000_000)
    expect(s.moreTotal).toBe(base.moreTotal)
    expect(moneySummary(withHome(false), T).moreTotal - base.moreTotal).toBe(20_000_000)
  })
  it('대출 승인액이 모자라면 부족분이 집 항목에 더해진다', () => {
    const d = withHome(true)
    d.homeFund.loanExpected = 95_000_000
    syncHomeItem(d)
    expect(homeItem(d)?.target).toBe(25_000_000)
  })
  it('계약금·잔금 날짜를 넣으면 자기부담분만 결제 일정으로(계약금 먼저), 낸 결제는 신혼집용 돈에서 빠진다', () => {
    const d = withHome(true)
    Object.assign(d.homeFund, { contractAmount: 12_000_000, contractDate: '2030-02-20', balanceDate: '2030-06-26' })
    syncHomeItem(d)
    expect(homeItem(d)!.payments.map((p) => [p.kind, p.amount, p.dueDate, p.paidBy])).toEqual([['계약금', 12_000_000, '2030-02-20', 'groom'], ['잔금', 8_000_000, '2030-06-26', 'groom']])
    const before = moneySummary(d, T)
    const start = d.finance.startCash
    applyWithCashAdjust(d, (x) => { const p = homeItem(x)!.payments[0]; p.paid = true; p.paidDate = '2030-02-20' })
    expect(d.finance.startCash).toBe(start) // 일반 가진 돈은 그대로
    const after = moneySummary(d, T)
    expect(after.homeCash.groom).toBe(8_000_000)
    expect(total(after.collected)).toBe(total(before.collected))
    expect(after.moreTotal).toBe(before.moreTotal)
  })
})

it('예식 후까지 이어지는 저축 계획은 마지막 달까지 계산하고 이미 저축한 달은 뺀다', () => {
  const d = doc()
  Object.assign(d.finance, { savingStart: '2030-02', savingMonths: 10, savings: [] })
  const s = moneySummary(d, '2030-01-31')
  expect(s.monthsLeft).toBe(10)
  expect(s.savings.rows[9].month).toBe('2030-11')
  expect(moneySummary(d, '2030-10-11').monthsLeft).toBe(2)
  d.finance.savings = d.finance.people.map(p => ({ month: '2030-10', personId: p.id, actual: 100, target: '' }))
  expect(moneySummary(d, '2030-10-11').monthsLeft).toBe(1)
  expect(moneySummary(d, '2030-12-01').monthsLeft).toBe(0)
})
