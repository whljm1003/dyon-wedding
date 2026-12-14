import { describe, expect, it } from 'vitest'
import { addAreaMoney, areaCategories, AREAS, areaSummary, areaTasks, groupDone, homeGroupRows, inTaskRange, isImportant, presetRange, rangeText, sortEntries, homeTopicOfGroup, homeTopicOfItem, homeTopicOfTask, isLate, itemArea, scheduleMonth, scheduleText, sortTasks, taskArea } from './areas'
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

  it('완료한 일: 할 일(안 해도 됨 제외) + 신혼집 체크리스트 묶음(하위 다 체크 = 1개 완료). 신혼여행 준비할 것은 할 일 목록이라 셈', () => {
    const d = doc()
    const t = (p: Partial<Task>): Task => ({ id: Math.random().toString(36), month: '2030-03', category: '웨딩', name: 'x', priority: '보통', status: '미확인', due: '', notes: '', ...p })
    d.tasks = [t({ status: '완료' }), t({ month: '2030-01' }), t({ status: '해당 없음' }), t({ category: '신혼여행' }), t({ category: '자금' })]
    d.tripTasks = [{ id: 'a', name: 'a', notes: '', done: true }]
    d.homeChecks = [{ id: 'h', stage: 'contract', name: 'h', done: false }]
    d.checks = ['a', 'b']; d.checkDone = [true]
    // 결혼식: 할 일 2(완료 1). 예전 '업체 계약 전 확인' 묶음은 업체마다의 체크리스트로 바뀌어 세지 않음
    expect(areaSummary(d, 'wedding', T)).toMatchObject({ done: 1, total: 2, overdue: 1 })
    expect(areaSummary(d, 'trip', T)).toMatchObject({ done: 1, total: 2, overdue: 0 })
    // 신혼집: 기본 묶음 3개(계약서 쓸 때 0/1, 잔금·대출 0/0)
    expect(areaSummary(d, 'home', T)).toMatchObject({ done: 0, total: 3 })
    d.checkDone = [true, true]; d.homeChecks[0].done = true
    expect(areaSummary(d, 'wedding', T)).toMatchObject({ done: 1, total: 2 })
    expect(areaSummary(d, 'home', T)).toMatchObject({ done: 1, total: 3 })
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

describe('신혼집 주제 탭 · 일정 한 목록', () => {
  const task = (p: Partial<Task>): Task => ({ id: Math.random().toString(36), month: '2030-03', category: '이사', name: 'x', priority: '보통', status: '미확인', due: '', notes: '', ...p })

  it('주제 기본 배치: 전세 → 계약, 대출·보증 → 대출, 가구·가전 → 가구·가전, 나머지 → 이사·입주 (저장 값이 있으면 그대로)', () => {
    const names = ['전세 예산·지역·자기자금 정리', '전세 계약 전 권리관계·대출·보증 확인', '대출 승인 받기', '필수 가구·가전 우선 구매', '이사 날짜 및 이사업체 예약', '입주·주소 변경·공과금 이전']
    expect(names.map((name) => homeTopicOfTask({ name }))).toEqual(['contract', 'contract', 'loan', 'furniture', 'move', 'move'])
    expect(homeTopicOfTask({ name: '전세 예산', homeTopic: 'move' })).toBe('move')
    expect(homeTopicOfItem({ id: 'i-home-own', categoryId: 'c-home', linked: 'homeOwnShare', name: '' })).toBe('contract')
    expect(homeTopicOfItem({ id: 'i-broker', categoryId: 'c-move', name: '부동산 중개수수료' })).toBe('contract')
    expect(homeTopicOfItem({ id: 'i-reserve-loan', categoryId: 'c-reserve', name: '전세대출·보증보험 관련 비용' })).toBe('loan')
    expect(homeTopicOfItem({ id: 'i-furnish', categoryId: 'c-furnish', name: '신혼 가구·가전' })).toBe('furniture')
    expect(homeTopicOfItem({ id: 'i-moving', categoryId: 'c-move', name: '이사 비용' })).toBe('move')
    expect([homeTopicOfGroup({ id: 'contract' }), homeTopicOfGroup({ id: 'balance' }), homeTopicOfGroup({ id: 'loan' }), homeTopicOfGroup({ id: 'hg1', homeTopic: 'move' })]).toEqual(['contract', 'contract', 'loan', 'move'])
  })

  it('전세·이사비 관련 자금 할 일은 신혼집으로(한 곳에서만 센다), 나머지 자금 할 일은 자금', () => {
    const a = task({ category: '자금', name: '1~3월 전세 계약금·이사비 확보 계획' })
    const b = task({ category: '자금', name: '이사 지출 결산 및 비상금 점검' })
    const c = task({ category: '자금', name: '결혼·이사·신혼여행 예산을 분리해 자금 계획 수립' })
    expect([taskArea(a), taskArea(b), taskArea(c)]).toEqual(['home', 'home', null])
    expect(areaTasks([a, b, c], null)).toEqual([c])
    expect(areaTasks([a, b, c], 'home')).toEqual([a, b])
    expect(homeTopicOfTask(a)).toBe('contract')
    expect(homeTopicOfTask(b)).toBe('move')
  })

  it('한 목록: 안 끝난 것 일정순(날짜, 없으면 그 달 끝) → 끝난 것 맨 아래, 안 해도 됨은 빠짐 · 지난 일정 표시', () => {
    const l = sortTasks([
      task({ id: 'done', month: '2030-01', status: '완료' }), task({ id: 'apr', month: '2030-04' }), task({ id: 'mar20', due: '2030-03-20' }),
      task({ id: 'mar', month: '2030-03' }), task({ id: 'jan', month: '2030-01' }), task({ id: 'skip', status: '해당 없음' }),
    ])
    expect(l.map((t) => t.id)).toEqual(['jan', 'mar20', 'mar', 'apr', 'done'])
    expect(isLate(task({ month: '2030-01' }), T)).toBe(true)
    expect(isLate(task({ due: '2030-03-10' }), T)).toBe(true)
    expect(isLate(task({ month: '2030-03' }), T)).toBe(false)
    expect(isLate(task({ month: '2030-01', status: '완료' }), T)).toBe(false)
    expect(scheduleMonth(task({ month: '2030-03', due: '2030-04-02' }))).toBe('2030-04')
  })
})

describe('일정 글씨 (모든 화면 같은 함수)', () => {
  it('올해면 연도 없이, 다른 해면 연도 붙임', () => {
    const today = '2026-12-14'
    expect(scheduleText({ month: '2026-10', due: '' }, today)).toBe('10월')
    expect(scheduleText({ month: '2026-12', due: '2026-12-20' }, today)).toBe('12월 20일')
    expect(scheduleText({ month: '2027-02', due: '' }, today)).toBe('2027년 2월')
    expect(scheduleText({ month: '2027-03', due: '2027-03-05' }, today)).toBe('2027년 3월 5일')
    expect(scheduleText({ month: '', due: '' }, today)).toBe('')
  })
})

describe('할 일 기간 필터', () => {
  const today = '2026-12-14'
  const t = (due: string, month: string, status = '미확인') => ({ due, month, status })
  it('이번 달 · 앞으로 3달 프리셋, 버튼 글씨', () => {
    expect(presetRange('month', today)).toMatchObject({ from: '2026-12-01', to: '2026-12-31' })
    const r = presetRange('next3', today)
    expect(r).toMatchObject({ from: '2026-12-01', to: '2027-02-28' })
    expect(rangeText(r, today)).toBe('12월 1일 ~ 2027년 2월 28일')
    expect([rangeText({ kind: 'all' }, today), rangeText({ kind: 'late' }, today)]).toEqual(['전체', '지난 일'])
  })
  it('날짜는 범위 안, 달만 있는 할 일은 그 달이 겹치면, 일정 없음은 전체에서만', () => {
    const r = { kind: 'range' as const, from: '2026-12-01', to: '2027-02-28' }
    expect(inTaskRange(t('2026-12-20', '2026-12'), r, today)).toBe(true)
    expect(inTaskRange(t('2027-03-01', '2027-03'), r, today)).toBe(false)
    expect(inTaskRange(t('', '2027-02'), r, today)).toBe(true)
    expect(inTaskRange(t('', '2026-11'), r, today)).toBe(false)
    expect(inTaskRange(t('', '2026-11'), { kind: 'range', from: '2026-11-30', to: '2026-12-05' }, today)).toBe(true)
    expect(inTaskRange(t('', ''), r, today)).toBe(false)
    expect(inTaskRange(t('', ''), { kind: 'all' }, today)).toBe(true)
    expect(inTaskRange(t('', '2026-10'), { kind: 'late' }, today)).toBe(true)
    expect(inTaskRange(t('', '2026-10', '완료'), { kind: 'late' }, today)).toBe(false)
  })
  it('중요 = 최우선·높음', () => {
    expect(['최우선', '높음', '보통', undefined].map((priority) => isImportant({ priority }))).toEqual([true, true, false, false])
  })
})

describe('체크리스트 묶음 = 하위 체크가 있는 할 일', () => {
  it('신혼집 묶음 날짜: 계약서 쓸 때 = 계약금 날짜, 잔금 치를 때 = 잔금일, 전세대출 = 없음(목록 끝)', () => {
    const d = createDefaults()
    d.homeFund = { ...d.homeFund, contractDate: '2027-01-10', balanceDate: '2027-02-20' }
    const g = homeGroupRows(d)
    expect(g.map((x) => [x.id, x.date, x.topic])).toEqual([['contract', '2027-01-10', 'contract'], ['balance', '2027-02-20', 'contract'], ['loan', '', 'loan']])
  })
  it('완료: 하위가 하나 이상이고 다 체크', () => {
    expect([groupDone({ done: 0, total: 0 }), groupDone({ done: 2, total: 3 }), groupDone({ done: 3, total: 3 })]).toEqual([false, false, true])
  })
})

describe('정렬: 날짜순 / 우선순위 높은 순 / 낮은 순 (같은 우선순위 안은 날짜순, 묶음은 보통)', () => {
  const l = [
    { key: '2026-12-20', priority: '보통', n: 'a' }, { key: '2026-10-32', priority: '높음', n: 'b' },
    { key: '2027-01-05', priority: '최우선', n: 'c' }, { key: '9999', n: 'g' }, { key: '2026-11-01', priority: '최우선', n: 'd' },
  ]
  it('날짜순', () => expect(sortEntries(l, 'date').map((x) => x.n).join('')).toBe('bdacg'))
  it('높은 순', () => expect(sortEntries(l, 'high').map((x) => x.n).join('')).toBe('dcbag'))
  it('낮은 순', () => expect(sortEntries(l, 'low').map((x) => x.n).join('')).toBe('agbdc'))
})
