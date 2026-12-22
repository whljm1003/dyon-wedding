import { describe, expect, it } from 'vitest'
import { createDefaults } from '../defaults'
import type { PlannerData } from '../types'
import { applyWithCashAdjust, applyWithCashAdjustDetail } from './cashAdjust'
import { cashFlow } from './cashflow'
import { budget, finance, item, pay } from './testkit'

/** 기준 달 2030-02, 가진 돈 300만, 계약 200만 항목에 미결제 계약금 40만(2030-02-10) + 잔금 160만(2030-05-01) */
function doc(): PlannerData {
  const d = createDefaults()
  d.finance = finance()
  d.budget = budget([item('sdm', { contract: 2_000_000, payments: [
    pay({ id: 'dep', kind: '계약금', amount: 400_000, dueDate: '2030-02-10' }),
    pay({ id: 'bal', kind: '잔금', amount: 1_600_000, dueDate: '2030-05-01' }),
  ] })])
  return d
}
const gap = (d: PlannerData) => { const f = cashFlow(d.budget, d.finance, d.finance.startMonth); return f.ownFunds - f.totalOutflow }
const setPaid = (id: string, paid: boolean, paidDate: string) => (d: PlannerData) => {
  const p = d.budget.items[0].payments.find((x) => x.id === id)!; p.paid = paid; p.paidDate = paid ? paidDate : p.paidDate
}

describe('결제를 냈어요로 기록할 때 가진 돈 맞추기 (A2)', () => {
  it('기준 달 안에 낸 결제: 가진 돈에서 빼서 여유가 늘지 않는다', () => {
    const d = doc(); const g0 = gap(d)
    const delta = applyWithCashAdjust(d, setPaid('dep', true, '2030-02-11'))
    expect(delta).toBe(400_000)
    expect(d.finance.startCash).toBe(2_600_000)
    expect(gap(d)).toBe(g0)
  })
  it('되돌리면(안 냄) 다시 더해 원래대로', () => {
    const d = doc(); const g0 = gap(d)
    applyWithCashAdjust(d, setPaid('dep', true, '2030-02-11'))
    const back = applyWithCashAdjust(d, setPaid('dep', false, ''))
    expect(back).toBe(-400_000)
    expect(d.finance.startCash).toBe(3_000_000)
    expect(gap(d)).toBe(g0)
  })
  it('결제를 지우면 다시 더한다', () => {
    const d = doc()
    applyWithCashAdjust(d, setPaid('dep', true, '2030-02-11'))
    applyWithCashAdjust(d, (x) => { x.budget.items[0].payments = x.budget.items[0].payments.filter((p) => p.id !== 'dep') })
    expect(d.finance.startCash).toBe(3_000_000)
  })
  it('기준 달 이후에 낸 결제: 월별 흐름이 이미 빼므로 가진 돈은 그대로(이중 차감 없음)', () => {
    const d = doc(); const g0 = gap(d)
    const delta = applyWithCashAdjust(d, setPaid('bal', true, '2030-03-05'))
    expect(delta).toBe(0)
    expect(d.finance.startCash).toBe(3_000_000)
    expect(gap(d)).toBe(g0)
  })
  it('가진 돈이나 기준 달을 직접 바꾸는 수정은 건드리지 않는다', () => {
    const d = doc()
    expect(applyWithCashAdjust(d, (x) => { setPaid('dep', true, '2030-02-11')(x); x.finance.startCash = 5_000_000 })).toBe(0)
    expect(d.finance.startCash).toBe(5_000_000)
  })
  it('토스트용: 전후 가진 돈과 바뀐 결제 이름·금액', () => {
    const d = doc()
    const r = applyWithCashAdjustDetail(d, setPaid('dep', true, '2030-02-11'))
    expect(r).toMatchObject({ delta: 400_000, from: 3_000_000, to: 2_600_000, changes: [{ label: 'sdm 계약금', amount: 400_000 }] })
  })
})
