import { describe, expect, it } from 'vitest'
import { syncHomeItem } from './home'
import { addAreaMoney, areaItems, homePaymentItems, areaSummary } from './areas'
import { createDefaults } from './defaults'
import { budget, item, pay } from './finance/testkit'
import { cashOutflows } from './finance/payments'
import { paymentMethod, paymentRows, paymentStatus, paymentTitle, paymentTotals } from './paymentList'
import { migrate } from './migrate'

const today = '2027-01-10'

describe('비용과 할 일의 결제 내역', () => {
  it('기한 당일은 예정이고 실제 결제 여부가 기한보다 우선한다', () => {
    expect(paymentStatus(pay(), today)).toBe('날짜 미정')
    expect(paymentStatus(pay({ dueDate: today }), today)).toBe('결제 예정')
    expect(paymentStatus(pay({ dueDate: '2027-01-01' }), today)).toBe('기한 지남')
    expect(paymentStatus(pay({ dueDate: '2027-01-01', paid: true }), today)).toBe('결제 완료')
  })

  it('포함 항목과 빈 결제는 빼고 서로 다른 항목의 같은 결제 ID를 구별한다', () => {
    const p = pay({ id: 'pay-home-cost', amount: 500 })
    const items = [item('a', { payments: [p, pay()] }), item('b', { payments: [{ ...p, dueDate: today }] }),
      item('c', { payments: [p], coveredByVenue: true })]
    const rows = paymentRows(items, today)
    expect(rows.map(r => r.item.id)).toEqual(['b', 'a'])
    expect(new Set(rows.map(r => r.key)).size).toBe(2)
    expect(paymentTotals(items).expected).toBe(1000)
  })

  it('여행 예산 안에서 할부 결제 한 건만 완료하고 월별 지출은 분리한다', () => {
    const d = createDefaults()
    d.tasks = []
    d.budget = budget([item('i-trip', { categoryId: 'c-trip', target: 5000000 })])
    const details = pay({ label: '항공권', method: '카드', plan: '할부', months: 6, paidDate: today, notes: '왕복' })
    addAreaMoney(d, { area: 'trip', categoryId: 'c-trip', itemId: 'i-trip', name: '', amount: 1200000,
      payKind: '기타', payer: 'both', paid: true, date: '2027-01-15', details }, { item: 'unused', payment: 'ticket' }, today)
    expect(d.tasks).toEqual([])
    const rows = paymentRows(migrate(d).budget.items, today)
    expect(rows).toHaveLength(1)
    const r = rows[0]
    expect(r.payment).toMatchObject({ id: 'ticket', dueDate: '2027-01-15', paidDate: today, notes: '왕복' })
    expect(paymentTitle(r.item, r.payment)).toBe('항공권')
    expect(paymentMethod(r.payment)).toBe('카드 6개월 할부')
    expect(paymentTotals(d.budget.items)).toMatchObject({ expected: 5000000, paid: 1200000, left: 3800000 })
    expect(areaSummary(d, 'trip', today)).toMatchObject({ done: 1, total: 1, left: 4800000 })
    const out = cashOutflows(d.budget, { weddingDate: '2027-09-10', startMonth: '2026-12' })
    expect(out.filter(x => x.paymentId === 'ticket').map(x => x.amount)).toEqual(Array(6).fill(200000))
  })
})

describe('신혼집 전체 비용', () => {
  it('계약금과 잔금은 자기부담만 반영하고, 대출과 가전 결제는 해당 예산 안에서 처리한다', () => {
    const d = createDefaults()
    Object.assign(d.homeFund, { deposit: 100000000, ownShare: 20000000, loanExpected: 80000000, contractAmount: 10000000, contractDate: today, balanceDate: '2027-03-01' })
    syncHomeItem(d)
    expect(homePaymentItems(d, 'contract').some(i => i.linked)).toBe(false)
    const before = paymentTotals(areaItems(d, 'home'))
    for (const [topic, id] of [['loan', 'i-reserve-loan'], ['furniture', 'i-furnish']] as const) {
      const it = homePaymentItems(d, topic).find(i => i.id === id)!
      expect(it).toBeDefined()
      it.estimate = 500000
      const total = paymentTotals(areaItems(d, 'home')).expected
      addAreaMoney(d, { area: 'home', homeTopic: topic, categoryId: it.categoryId, itemId: it.id, name: '', amount: 300000, payKind: '기타', date: today, payer: 'both', paid: true }, { item: 'unused', payment: id }, today)
      expect(paymentTotals(areaItems(d, 'home')).expected).toBe(total)
    }
    const rows = paymentRows(areaItems(d, 'home'), today)
    expect(rows.filter(r => r.item.linked).map(r => r.payment.amount)).toEqual([10000000, 10000000])
    expect(paymentTotals(areaItems(d, 'home')).paid).toBe(before.paid + 600000)
  })
})
