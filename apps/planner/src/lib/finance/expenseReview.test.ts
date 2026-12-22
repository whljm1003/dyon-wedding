import { guestImpact } from '../guests'
import { describe, expect, it } from 'vitest'
import { areaSummary } from '../areas'
import { createDefaults } from '../defaults'
import { addHomeCost, homeItem, syncHomeItem } from '../home'
import { migrate, toPlain } from '../migrate'
import { budgetTotals } from './budget'
import { currentCash, expenseReview, extraSaving } from './dashboard'
import { savingsSummary } from './funds'
import { listPayments, totalPaid } from './payments'
import { moneySummary, total } from './people'

describe('전세보증금 분리', () => {
  it('기존 문서의 합산 방식은 유지하고 분리 후에는 전세 납부 일정만 남긴다', () => {
    const d = createDefaults()
    d.budget.items = []
    Object.assign(d.finance, { startCash: 100000, startMonth: '2026-08' })
    Object.assign(d.homeFund, { deposit: 900000, ownShare: 300000, ownShareReady: true, loanExpected: 600000,
      contractAmount: 150000, contractDate: '2026-10-02', balanceDate: '2027-02-01' })
    syncHomeItem(d)
    const house = homeItem(d)!
    const fee = addHomeCost(d, { name: '이사', amount: 6000, payer: 'groom', date: '2026-10-02' }, 'fee')
    for (const i of [house, fee]) Object.assign(i.payments[0], { paid: true, paidDate: '2026-10-02' })
    expect(budgetTotals(d.budget).expected).toBe(306000)
    d.budget.separateDeposit = true
    const saved = migrate(toPlain(d))
    const today = '2026-12-11'
    expect(listPayments(saved.budget)).toHaveLength(3)
    expect(totalPaid(saved.budget)).toBe(6000)
    expect(currentCash(saved.budget, saved.finance, today)).toBe(94000)
    expect(areaSummary(saved, 'home', today)).toMatchObject({ need: 6000, paid: 6000, left: 0 })
    const s = moneySummary(saved, today)
    expect(total(s.cash)).toBe(94000)
    expect(total(s.homeCash)).toBe(0)
    expect(s.flow.totalOutflow).toBe(6000)
    expect(s.need).toBe(6000)
    expect(expenseReview({ ...saved.budget, targetTotal: 5000 }).difference).toBe(1000)
  })
  it('추가 저축은 남은 저축 예정월로 나누고 원 단위로 올린다', () => {
    const f = createDefaults().finance
    Object.assign(f, { savingStart: '2027-01', savingMonths: 8 })
    const s = savingsSummary(f, '2026-12')
    expect(extraSaving(s, '2026-12', 801)).toBe(101)
    expect(extraSaving(s, '2027-07', 801)).toBe(401)
    expect(extraSaving(s, '2027-09', 801)).toBeNull()
  })
  it('삭제한 기본 할 일을 새로고침 때 다시 만들지 않는다', () => {
    const d = migrate({})
    d.tasks.shift()
    expect(migrate(toPlain(d)).tasks).toEqual(d.tasks)
  })
})

it('계약 인원 대비 추가 비용과 추가 예상 축의금의 차이만 표시한다', () => {
  const d = createDefaults()
  d.budget.venueGuests = 10
  d.venue = [{ id: 'food', name: '식사', unit: 70000, qty: 10, amount: 700000, status: '', notes: '' }]
  Object.assign(d.finance.gift, { guests: 12, perGuest: 100000, ratioPct: 65 })
  expect(guestImpact(d)).toMatchObject({ extra: 2, cost: 140000, addedGift: 130000, net: 10000 })
  d.finance.gift.ratioPct = 75
  expect(guestImpact(d)?.net).toBe(-10000)
  d.finance.gift.guests = 10
  expect(guestImpact(d)).toBeNull()
})
