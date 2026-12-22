import { describe, expect, it } from 'vitest'
import { createDefaults } from './defaults'
import { moneySummary, total } from './finance/people'
import { addCheckGroup, addHomeCost, DEFAULT_CHECK_GROUPS, HOME_COST_CATEGORY, homeCheckGroups, removeCheckGroup, removeHomeCost, renameCheckGroup, updateHomeCost } from './home'
import { migrate, toPlain } from './migrate'
import { monthPlan } from './plan'

const T = '2026-12-11'

describe('신혼집에 드는 돈: 직접 추가한 항목은 예산의 신혼집 대분류로', () => {
  it('추가하면 총 필요한 돈·앞으로 쓸 돈이 그만큼 늘고, 결제일이 있으면 그 달 쓸 돈에 나온다', () => {
    const d = createDefaults()
    const before = moneySummary(d, T)
    const it_ = addHomeCost(d, { name: '예시 입주 청소', amount: 350_000, payer: 'bride', date: '2027-01-15' }, 'i-test-cost')
    expect(it_.categoryId).toBe(HOME_COST_CATEGORY)
    expect(it_.homeCost).toBe(true)
    const after = moneySummary(d, T)
    expect(after.need - before.need).toBe(350_000)
    expect(total(after.future) - total(before.future)).toBe(350_000)
    expect(after.future.bride - before.future.bride).toBe(350_000)
    const jan = monthPlan(d, '2027-01', T)
    expect(jan.spend.some((e) => e.type === 'payment' && e.item.id === 'i-test-cost' && e.payment.amount === 350_000)).toBe(true)
  })

  it('결제일이 없으면 날짜 미정 결제(낸 사람 유지)로 들어가고, 쓸 돈 목록에는 안 나온다', () => {
    const d = createDefaults()
    addHomeCost(d, { name: '예시 커튼', amount: 120_000, payer: 'bride' }, 'i-test-c2')
    expect(d.budget.items.find((i) => i.id === 'i-test-c2')!.payments).toMatchObject([{ amount: 120_000, dueDate: '', paid: false, paidBy: 'bride' }])
    expect(['2026-12', '2027-01'].some((m) => monthPlan(d, m, T).spend.some((e) => e.item.id === 'i-test-c2'))).toBe(false)
  })

  it('고치기: 이름·금액·결제일 반영, 결제일을 지우면 날짜 미정 결제로(낸 사람은 남음)', () => {
    const d = createDefaults()
    addHomeCost(d, { name: '예시', amount: 100_000, date: '2027-02-01' }, 'i-x')
    updateHomeCost(d, 'i-x', { name: '예시 바뀜', amount: 150_000, date: '2027-03-01', payer: 'groom' })
    const x = d.budget.items.find((i) => i.id === 'i-x')!
    expect([x.name, x.target, x.payments[0].amount, x.payments[0].dueDate, x.payments[0].paidBy]).toEqual(['예시 바뀜', 150_000, 150_000, '2027-03-01', 'groom'])
    updateHomeCost(d, 'i-x', { name: '예시 바뀜', amount: 150_000 })
    expect(x.payments).toMatchObject([{ amount: 150_000, dueDate: '', paidBy: 'groom' }])
  })

  it('지우기는 되돌리기용으로 항목과 자리를 돌려준다', () => {
    const d = createDefaults()
    addHomeCost(d, { name: '예시', amount: 100_000 }, 'i-y')
    const n = d.budget.items.length
    const r = removeHomeCost(d, 'i-y')!
    expect(d.budget.items.length).toBe(n - 1)
    d.budget.items.splice(r.index, 0, r.item)
    expect(d.budget.items.length).toBe(n)
  })
})

describe('신혼집 체크리스트 묶음', () => {
  it('새 필드가 없으면 기본 3개, 묶음 추가·이름 고치기, 기본 묶음은 지울 수 없음', () => {
    const d = createDefaults()
    expect(homeCheckGroups(d).map((g) => g.id)).toEqual(['contract', 'balance', 'loan'])
    addCheckGroup(d, '예시 묶음', 'hg-1')
    d.homeChecks.push({ id: 'c1', stage: 'hg-1', name: '예시 항목', done: false })
    renameCheckGroup(d, 'contract', '계약할 때')
    expect(homeCheckGroups(d).map((g) => [g.id, g.name, !!g.builtin])).toEqual([['contract', '계약할 때', true], ['balance', '잔금 치를 때', true], ['loan', '전세대출', true], ['hg-1', '예시 묶음', false]])
    expect(removeCheckGroup(d, 'loan')).toBeNull()
    const r = removeCheckGroup(d, 'hg-1')!
    expect(r.checks.map((c) => c.id)).toEqual(['c1'])
    expect(d.homeChecks.some((c) => c.stage === 'hg-1')).toBe(false)
    expect(homeCheckGroups(d).length).toBe(3)
    expect(DEFAULT_CHECK_GROUPS[0].name).toBe('계약서 쓸 때') // 기본값은 바뀌지 않음
  })

  it('마이그레이션: 새 필드(묶음·직접 추가 항목)는 그대로 유지되고, 없는 문서는 예전처럼 읽힌다', () => {
    const old = toPlain(migrate(toPlain(createDefaults()))) as unknown as Record<string, unknown>
    delete old.homeCheckGroups
    const d = migrate(old as never)
    expect(d.homeCheckGroups).toBeUndefined()
    expect(homeCheckGroups(d).length).toBe(3)
    addCheckGroup(d, '예시 묶음', 'hg-2')
    addHomeCost(d, { name: '예시', amount: 100_000, date: '2027-01-10' }, 'i-z')
    const again = migrate(toPlain(d))
    expect(homeCheckGroups(again).map((g) => g.id)).toContain('hg-2')
    expect(again.budget.items.find((i) => i.id === 'i-z')?.homeCost).toBe(true)
  })
})
