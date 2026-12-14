import { describe, expect, it } from 'vitest'
import { addAreaMoney, areaCategories, AREAS, areaSummary, groupTasks, itemArea, taskArea } from './areas'
import { createDefaults } from './defaults'
import { moneySummary } from './finance/people'
import { budget, cat, finance, item, pay } from './finance/testkit'
import { HOME_COST_PAYMENT, syncHomeItem } from './home'
import type { PlannerData, Task } from './types'

const T = '2030-03-15'
/** 임의 금액: 결혼식 3개 대분류 · 신혼여행 · 신혼집(이사·가구·전세 자기부담) · 예비비의 대출 비용 */
function doc(): PlannerData {
  const d = createDefaults()
  d.finance = finance({ startCash: 2_000_000 })
  d.budget = budget([
    item('i-venue', { categoryId: 'c-ceremony', contract: 5_000_000, payments: [pay({ amount: 1_000_000, paid: true, paidDate: '2030-02-05', paidBy: 'groom' })] }),
    item('i-sdm-pkg', { categoryId: 'c-sdm', target: 2_000_000 }),
    item('i-thanks', { categoryId: 'c-invite', target: 300_000, coveredByVenue: true }),
    item('i-trip', { categoryId: 'c-trip', target: 4_000_000, payments: [pay({ amount: 1_500_000, dueDate: '2030-05-01', plan: '할부', months: 3 })] }),
    item('i-moving', { categoryId: 'c-move', target: 700_000, payments: [pay({ amount: 700_000, paid: true, paidDate: '2030-03-02', paidBy: 'bride' })] }),
    item('i-furnish', { categoryId: 'c-furnish', target: 3_000_000 }),
    item('i-reserve-loan', { categoryId: 'c-reserve', target: 400_000 }),
    item('i-reserve-etc', { categoryId: 'c-reserve', target: 500_000 }),
  ], ['c-ceremony', 'c-sdm', 'c-invite', 'c-move', 'c-furnish', 'c-trip', 'c-reserve'].map((id, i) => cat(id, { order: i })))
  d.homeFund = { ...d.homeFund, deposit: 100_000_000, ownShare: 20_000_000, loanExpected: 80_000_000, contractAmount: 10_000_000, contractDate: '2030-03-01', ownShareReady: true, ownShareHolder: 'groom' }
  syncHomeItem(d)
  return d
}

describe('영역 세 개: 결혼식 · 신혼여행 · 신혼집', () => {
  it('항목의 영역: 신혼여행 대분류 / 신혼집(자기부담·이사·가구·대출 비용·직접 추가) / 그 밖은 결혼식', () => {
    const d = doc()
    const by = Object.fromEntries(d.budget.items.map((i) => [i.id, itemArea(i)]))
    expect(by).toEqual({
      'i-venue': 'wedding', 'i-sdm-pkg': 'wedding', 'i-thanks': 'wedding', 'i-reserve-etc': 'wedding',
      'i-trip': 'trip',
      'i-moving': 'home', 'i-furnish': 'home', 'i-reserve-loan': 'home', 'i-home-own': 'home',
    })
    expect(itemArea({ id: 'x', categoryId: 'c-sdm', homeCost: true })).toBe('home')
  })

  it('할 일의 영역: 웨딩 · 신혼여행 · 이사, 자금은 대시보드(영역 없음)', () => {
    expect(['웨딩', '신혼여행', '이사', '자금'].map((category) => taskArea({ category }))).toEqual(['wedding', 'trip', 'home', null])
  })

  it('세 영역 드는 돈의 합 = 총 필요한 돈, 낸 돈 합 = 지금까지 쓴 돈 (본식 포함 항목·할부 포함)', () => {
    const d = doc()
    const s = moneySummary(d, T)
    const a = AREAS.map((k) => areaSummary(d, k, T))
    expect(a.reduce((t, x) => t + x.need, 0)).toBe(s.need)
    expect(a.reduce((t, x) => t + x.paid, 0)).toBe(s.spent.groom + s.spent.bride)
    for (const x of a) expect(x.need).toBe(x.paid + x.left)
    // 결혼식 5,000,000 + 2,000,000 + 예비비 500,000 (본식 포함 300,000은 빠짐)
    expect(a[0]).toMatchObject({ need: 7_500_000, paid: 1_000_000 })
    expect(a[1]).toMatchObject({ need: 4_000_000, paid: 0 })
    // 신혼집: 자기부담 20,000,000 + 이사 700,000 + 가구 3,000,000 + 대출 비용 400,000
    expect(a[2]).toMatchObject({ need: 24_100_000, paid: 700_000 })
  })

  it('할 일 진행: 분류가 맞는 할 일(안 해도 됨 제외) + 여행 준비할 것 · 신혼집 체크리스트', () => {
    const d = doc()
    const t = (p: Partial<Task>): Task => ({ id: Math.random().toString(36), month: '2030-03', category: '웨딩', name: 'x', priority: '보통', status: '미확인', due: '', notes: '', ...p })
    d.tasks = [t({ status: '완료' }), t({ month: '2030-01' }), t({ status: '해당 없음' }), t({ category: '신혼여행' }), t({ category: '자금' })]
    d.tripTasks = [{ id: 'a', name: 'a', notes: '', done: true }]
    d.homeChecks = [{ id: 'h', stage: 'contract', name: 'h', done: false }]
    expect(areaSummary(d, 'wedding', T)).toMatchObject({ done: 1, total: 2, overdue: 1 })
    expect(areaSummary(d, 'trip', T)).toMatchObject({ done: 1, total: 2, overdue: 0 })
    expect(areaSummary(d, 'home', T)).toMatchObject({ done: 0, total: 1 })
  })

  it('할 일 묶기: 밀린 일 → 이번 달(끝난 것 포함) → 나중(달 순서)', () => {
    const t = (id: string, month: string, status = '미확인'): Task => ({ id, month, category: '웨딩', name: id, priority: '보통', status, due: '', notes: '' })
    const g = groupTasks([t('late', '2030-01'), t('doneOld', '2030-01', '완료'), t('now', '2030-03'), t('nowDone', '2030-03', '완료'), t('may', '2030-05'), t('apr', '2030-04'), t('skip', '2030-04', '해당 없음')], T)
    expect(g.overdue.map((x) => x.id)).toEqual(['late'])
    expect(g.thisMonth.map((x) => x.id)).toEqual(['now', 'nowDone'])
    expect(g.later.map((x) => [x.month, x.list.map((y) => y.id)])).toEqual([['2030-04', ['apr']], ['2030-05', ['may']]])
  })

  it('+ 추가: 새 항목(결제일·낸 사람·이미 냄) → 영역 드는 돈·낸 돈과 총 필요한 돈이 같이 늘어난다', () => {
    const d = doc()
    const before = moneySummary(d, T).need
    const w0 = areaSummary(d, 'wedding', T)
    addAreaMoney(d, { area: 'wedding', categoryId: 'c-sdm', name: '스드메 계약금', amount: 300_000, payKind: '계약금', date: '2030-03-10', payer: 'groom', paid: true }, { item: 'n1', payment: 'p1' }, T)
    const w1 = areaSummary(d, 'wedding', T)
    expect(w1.need - w0.need).toBe(300_000)
    expect(w1.paid - w0.paid).toBe(300_000)
    expect(moneySummary(d, T).need - before).toBe(300_000)
    expect(d.budget.items.find((i) => i.id === 'n1')!.payments[0]).toMatchObject({ paid: true, paidDate: '2030-03-10', paidBy: 'groom', kind: '계약금' })
  })

  it('+ 추가: 기존 항목에는 결제만 더하고, 신혼집 이사 대분류의 새 항목은 신혼집에서 추가하던 모양으로', () => {
    const d = doc()
    addAreaMoney(d, { area: 'wedding', categoryId: 'c-sdm', itemId: 'i-sdm-pkg', name: '', amount: 500_000, payKind: '계약금', date: '2030-04-01', payer: 'both', paid: false }, { item: 'n', payment: 'p' }, T)
    expect(d.budget.items.find((i) => i.id === 'i-sdm-pkg')!.payments).toHaveLength(1)
    expect(d.budget.items.some((i) => i.id === 'n')).toBe(false)
    const h = addAreaMoney(d, { area: 'home', categoryId: 'c-move', name: '입주 청소', amount: 400_000, payKind: '기타', date: '', payer: 'both', paid: false }, { item: 'n2', payment: 'p2' }, T)
    expect(h).toMatchObject({ homeCost: true, target: 400_000 })
    expect(h.payments).toMatchObject([{ id: HOME_COST_PAYMENT, dueDate: '', amount: 400_000, paid: false }])
    const h2 = addAreaMoney(d, { area: 'home', categoryId: 'c-move', name: '도배', amount: 100_000, payKind: '기타', date: '2030-04-02', payer: 'bride', paid: false }, { item: 'n3', payment: 'p3' }, T)
    expect(h2.payments[0].id).toBe(HOME_COST_PAYMENT)
  })

  it('+ 추가: 결제일이 없어도 낸 사람·구분·금액이 남고(날짜 미정), 이미 냈으면 오늘 날짜로', () => {
    const d = doc()
    const need0 = moneySummary(d, T).need
    const a = addAreaMoney(d, { area: 'wedding', categoryId: 'c-sdm', name: '테스트', amount: 150_000, payKind: '계약금', date: '', payer: 'groom', paid: false }, { item: 'n1', payment: 'p1' }, T)
    expect(a.payments).toMatchObject([{ kind: '계약금', amount: 150_000, dueDate: '', paidBy: 'groom', paid: false }])
    expect(moneySummary(d, T).need - need0).toBe(150_000)
    const b = addAreaMoney(d, { area: 'wedding', categoryId: 'c-sdm', name: '테스트2', amount: 50_000, payKind: '기타', date: '', payer: 'bride', paid: true }, { item: 'n2', payment: 'p2' }, T)
    expect(b.payments[0]).toMatchObject({ paid: true, dueDate: T, paidDate: T, paidBy: 'bride' })
    expect(areaSummary(d, 'wedding', T).paid - areaSummary(doc(), 'wedding', T).paid).toBe(50_000)
  })

  it('영역별로 고를 수 있는 대분류 (신혼집 자기부담 대분류는 빠짐)', () => {
    const d = doc()
    expect(areaCategories(d, 'trip').map((c) => c.id)).toEqual(['c-trip'])
    expect(areaCategories(d, 'home').map((c) => c.id)).toEqual(['c-move', 'c-furnish'])
    expect(areaCategories(d, 'wedding').map((c) => c.id)).toEqual(['c-ceremony', 'c-sdm', 'c-invite', 'c-reserve'])
  })
})
