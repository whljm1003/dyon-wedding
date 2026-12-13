import { describe, expect, it } from 'vitest'
import { createDefaults } from './defaults'
import { migrate, toPlain } from './migrate'
import { applySeed, parseSeed, type SeedFile } from './seed'
import type { PlannerData } from './types'

/** 새 필드가 없는 옛 문서 (이전 버전 앱이 저장한 형태) + 사용자가 바꾼 값 */
function oldDoc(): Partial<PlannerData> & Record<string, unknown> {
  const d = toPlain(createDefaults()) as Partial<PlannerData> & Record<string, unknown>
  delete d.budget
  delete d.finance
  delete d.homeFund
  d.target = 27_000_000
  d.wedding!.find((w) => w.id === 'w2')!.name = '스드메 (A업체)'
  d.wedding!.find((w) => w.id === 'w2')!.quote = 2_800_000
  d.wedding!.find((w) => w.id === 'w4')!.quote = 1_200_000
  d.wedding!.push({ id: 'new1', name: '부케', budget: 200_000, quote: 180_000, deposit: 50_000, balance: 130_000, due: '2027-09-01', status: '진행 중', notes: '생화' })
  d.home!.find((h) => h.name === '중개보수')!.actual = 650_000
  d.vendors![0].notes = '사용자 메모'
  d.tasks![0].status = '완료'
  d.extraField = { keep: true }
  return d
}

const LEGACY_KEYS = ['target', 'wedding', 'venue', 'home', 'vendors', 'safety', 'checks', 'tripTasks'] as const

describe('마이그레이션: 옛 문서 → 새 구조', () => {
  it('기존 필드는 한 글자도 바뀌지 않는다', () => {
    const raw = oldDoc()
    const before = structuredClone(raw)
    const m = migrate(raw)
    for (const k of LEGACY_KEYS) expect(m[k], k).toEqual(before[k])
    expect(m.tasks.slice(0, before.tasks!.length)).toEqual(before.tasks)
    expect((m as unknown as Record<string, unknown>).extraField).toEqual({ keep: true })
  })

  it('견적·계약금·잔금은 새 항목으로 복사하고, 완료 여부는 확인 필요로 둔다', () => {
    const m = migrate(oldDoc())
    const venue = m.budget.items.find((i) => i.id === 'i-venue')!
    expect(venue.estimate).toBe(15_191_000)
    expect(venue.contract).toBe('') // 계약 금액은 자동으로 채우지 않음
    expect(venue.payments.map((p) => [p.kind, p.amount, p.paid, p.needsCheck])).toEqual([['계약금', 500_000, false, true], ['잔금', 14_691_000, false, true]])
    expect(venue.legacyId).toBe('w1')
    expect(m.budget.items.find((i) => i.id === 'i-ring')!.estimate).toBe(1_200_000)
  })

  it('이름이 바뀌었거나 사용자가 추가한 항목은 미분류로 데이터째 옮긴다', () => {
    const m = migrate(oldDoc())
    const sdm = m.budget.items.find((i) => i.legacyId === 'w2')!
    expect(sdm).toMatchObject({ id: 'i-legacy-w2', categoryId: 'c-misc', name: '스드메 (A업체)', target: 3_000_000, estimate: 2_800_000, needsCheck: true })
    const bouquet = m.budget.items.find((i) => i.legacyId === 'new1')!
    expect(bouquet.payments.map((p) => p.amount)).toEqual([50_000, 130_000])
    expect(bouquet.payments[1].dueDate).toBe('2027-09-01')
    expect(m.budget.items.find((i) => i.id === 'i-sdm-pkg')!.estimate).toBe('')
  })

  it('예산 구조 항목의 금액은 비어 있다 (금액은 초기값 JSON으로)', () => {
    const m = migrate(oldDoc())
    expect(m.budget.categories.every((c) => c.saving === '' && c.base === '' && c.adjusted === '')).toBe(true)
    expect(m.budget.targetTotal).toBe('')
    expect(m.finance.startCash).toBe('')
    expect(m.homeFund.deposit).toBe('')
    const untouched = m.budget.items.filter((i) => !i.legacyId && !i.needsCheck)
    expect(untouched.every((i) => i.target === '' && i.estimate === '' && i.contract === '')).toBe(true)
  })

  it('전세·이사 표의 소비성 행은 예산 항목으로 복사하고 원본 행은 이동 표시만 한다', () => {
    const raw = oldDoc()
    const m = migrate(raw)
    expect(m.budget.items.find((i) => i.id === 'i-broker')!.estimate).toBe(650_000)
    const brokerRow = m.home.find((h) => h.name === '중개보수')!
    expect(m.homeFund.movedRows[brokerRow.id]).toBe('i-broker')
    expect(brokerRow.actual).toBe(650_000) // 원본 그대로
    const depositRow = m.home.find((h) => h.name === '전세 보증금 자기자금')!
    expect(m.homeFund.movedRows[depositRow.id]).toBeUndefined()
  })

  it('멱등: 두 번 돌려도 같다', () => {
    const once = toPlain(migrate(oldDoc()))
    const twice = toPlain(migrate(structuredClone(once)))
    expect(twice).toEqual(once)
  })

  it('지운 초기 항목은 다시 생기지 않는다', () => {
    const once = toPlain(migrate(oldDoc()))
    once.budget.items = once.budget.items.filter((i) => i.id !== 'i-yedan')
    const again = migrate(structuredClone(once))
    expect(again.budget.items.some((i) => i.id === 'i-yedan')).toBe(false)
  })

  it('나중에 같은 이름으로 추가한 전세·이사 행은 자동으로 숨기지 않는다', () => {
    const once = toPlain(migrate(oldDoc()))
    once.home.push({ id: 'hx', name: '이사 비용', budget: 1, actual: '', due: '', status: '', notes: '' })
    expect(migrate(structuredClone(once)).homeFund.movedRows.hx).toBeUndefined()
  })

  it('옛 백업 파일(JSON)을 가져와도 같은 결과', () => {
    const fromBackup = migrate(JSON.parse(JSON.stringify(oldDoc())))
    expect(toPlain(fromBackup)).toEqual(toPlain(migrate(oldDoc())))
  })

  it('새 필드 일부만 있는 문서: 있는 값은 유지하고 빠진 값만 채운다', () => {
    const raw = oldDoc() as Record<string, unknown>
    raw.finance = { startCash: 1_234_000, people: [{ id: 'groom', label: '신랑', monthlyTarget: 300_000 }], gift: { guests: 50 } }
    raw.budget = { categories: [{ id: 'c1', name: '직접 만든 대분류', future: 'x' }], items: [{ id: 'a', name: '항목', categoryId: 'c1', target: 10 }] }
    const m = migrate(raw as Partial<PlannerData>)
    expect(m.finance.startCash).toBe(1_234_000)
    expect(m.finance.people.map((p) => [p.id, p.monthlyTarget])).toEqual([['groom', 300_000], ['bride', '']])
    expect(m.finance.gift).toMatchObject({ guests: 50, perGuest: '', expectedDate: '2027-09-11', received: [] })
    expect(m.finance.credit.loans).toEqual([])
    expect(m.budget.items[0]).toMatchObject({ id: 'a', target: 10, payments: [], coveredByVenue: false })
    expect((m.budget.categories[0] as unknown as Record<string, unknown>).future).toBe('x')
    expect(m.budget.categories.some((c) => c.id === 'c-misc')).toBe(true)
  })

  it('목록 필드가 null이어도 앱이 열린다 (null 방어만)', () => {
    const raw = { ...oldDoc(), tasks: null, wedding: null, venue: null, home: null, vendors: null, safety: null, checks: null, tripTasks: null, safeDone: null, checkDone: null } as unknown as Partial<PlannerData>
    const m = migrate(raw)
    for (const k of ['tasks', 'wedding', 'venue', 'home', 'vendors', 'safety', 'checks', 'tripTasks', 'safeDone', 'checkDone'] as const) expect(Array.isArray(m[k])).toBe(true)
    expect(m.vendors).toEqual([])
    expect(m.safety).toEqual(createDefaults().safety)
    expect(m.budget.items.length).toBeGreaterThan(0)
    // 목록 안의 null 칸도 건너뛴다
    const m2 = migrate({ ...oldDoc(), tasks: [null, ...oldDoc().tasks!] } as unknown as Partial<PlannerData>)
    expect(m2.tasks.every((t) => t && typeof t.name === 'string')).toBe(true)
  })

  it('빈 문서는 기본값', () => {
    const m = migrate(null)
    expect(m.budget.items.length).toBeGreaterThan(20)
    expect(m.budget.items.find((i) => i.id === 'i-venue')!.estimate).toBe(15_191_000)
  })
})

const seed: SeedFile = {
  kind: 'wedding-planner-seed',
  version: 1,
  budget: {
    targetTotal: 32_000_000,
    benchmarks: [{ label: '기준', amount: 32_000_000 }],
    categories: { 'c-sdm': { saving: 1_000, base: 2_000, adjusted: 1_000 }, 'c-nope': { saving: 1 } },
    items: {
      'i-venue': { target: 10_000_000, contract: 15_191_000, payments: [{ kind: '계약금', amount: 500_000, paid: true }] },
      'i-sdm-pkg': { target: 2_300_000 },
      'i-father-suit': { notes: '기존 정장 활용 예정' },
    },
  },
  finance: { startCash: 1_000_000, people: { groom: { monthlyTarget: 100 }, bride: { monthlyTarget: 200 } }, gift: { guests: 10, ratioPct: 50 }, credit: { limit: 7 } },
  homeFund: { deposit: 9, contractStatus: '완료' },
}

describe('초기값 가져오기', () => {
  it('빈 칸만 채우고 이미 있는 값은 바꾸지 않는다', () => {
    const d = migrate(oldDoc())
    d.budget.items.find((i) => i.id === 'i-sdm-pkg')!.target = 2_000_000
    const before = structuredClone(d)
    const r = applySeed(d, seed)
    expect(d.budget.items.find((i) => i.id === 'i-sdm-pkg')!.target).toBe(2_000_000)
    expect(r.kept).toContain('스드메 패키지.목표')
    expect(d.budget.targetTotal).toBe(32_000_000)
    expect(d.budget.categories.find((c) => c.id === 'c-sdm')).toMatchObject({ saving: 1_000, base: 2_000, adjusted: 1_000 })
    expect(d.finance).toMatchObject({ startCash: 1_000_000, credit: { limit: 7 } })
    expect(d.finance.people.map((p) => p.monthlyTarget)).toEqual([100, 200])
    expect(d.homeFund).toMatchObject({ deposit: 9, contractStatus: '완료' })
    expect(r.unknown).toEqual(['c-nope'])
    for (const k of LEGACY_KEYS) expect(d[k], k).toEqual(before[k])
  })

  it('계약 금액은 비어 있을 때만 채우고, 옮겨 온 계약금의 완료 여부를 확정한다', () => {
    const d = migrate(oldDoc())
    applySeed(d, seed)
    const venue = d.budget.items.find((i) => i.id === 'i-venue')!
    expect(venue.contract).toBe(15_191_000)
    expect(venue.estimate).toBe(15_191_000)
    expect(venue.payments[0]).toMatchObject({ kind: '계약금', amount: 500_000, paid: true })
    expect(venue.payments[0].needsCheck).toBeUndefined()
    expect(venue.payments[1]).toMatchObject({ kind: '잔금', paid: false, needsCheck: true })
    expect(venue.payments).toHaveLength(2)
  })

  it('이미 확인한 결제의 완료 여부는 초기값으로 바꾸지 않는다', () => {
    const d = migrate(oldDoc())
    const dep = d.budget.items.find((i) => i.id === 'i-venue')!.payments[0]
    dep.paid = false
    delete dep.needsCheck
    applySeed(d, seed)
    expect(dep.paid).toBe(false)
  })

  it('멱등: 두 번째 가져오기는 채울 칸이 없다', () => {
    const d = migrate(oldDoc())
    expect(applySeed(d, seed).filled.length).toBeGreaterThan(10)
    const snapshot = structuredClone(d)
    expect(applySeed(d, seed).filled).toEqual([])
    expect(d).toEqual(snapshot)
  })

  it('형식이 다른 파일은 거부한다', () => {
    expect(() => parseSeed('{"tasks":[]}')).toThrow()
    expect(parseSeed(JSON.stringify(seed)).version).toBe(1)
  })
})

describe('새 필드(2026-12-11): 추가만, 기존 문서는 그대로 읽힘', () => {
  const old = () => {
    const d = toPlain(migrate(toPlain(createDefaults()))) as unknown as Record<string, unknown>
    delete d.homeChecks
    return d
  }
  it('새 필드가 없는 문서: 그대로 열리고 낸 사람·종류·두 칸은 비어 있다(= 같이·할 일·합계 사용)', () => {
    const d = migrate(old() as Partial<PlannerData>)
    expect(d.finance.startCashByPerson).toBeUndefined()
    expect(d.tasks.filter((t) => t.id !== 't-venue-guests').every((t) => t.kind === undefined)).toBe(true)
    expect(d.budget.items.flatMap((i) => i.payments).every((p) => p.paidBy === undefined)).toBe(true)
    expect(d.homeChecks.map((x) => x.stage)).toEqual(expect.arrayContaining(['contract', 'balance', 'loan']))
  })
  it('새 필드가 있는 문서는 값을 그대로 유지하고, 지우면 예전처럼 읽힌다(되돌리기)', () => {
    const src = old()
    const d = migrate(src as Partial<PlannerData>)
    d.finance.startCashByPerson = { groom: 1, bride: 2 }
    d.finance.groomSharePct = 60
    d.tasks[0].kind = '정할 일'; d.tasks[0].decision = 'A안'
    d.budget.items[0].payments.push({ id: 'p-x', kind: '기타', amount: 10, dueDate: '', paidDate: '', paid: false, method: '', plan: '일시불', months: '', firstMonth: '', notes: '', paidBy: 'bride' })
    d.homeChecks[0].done = true
    const again = migrate(toPlain(d))
    expect(again.finance.startCashByPerson).toEqual({ groom: 1, bride: 2 })
    expect(again.finance.groomSharePct).toBe(60)
    expect(again.tasks[0]).toMatchObject({ kind: '정할 일', decision: 'A안' })
    expect(again.budget.items[0].payments.find((p) => p.id === 'p-x')?.paidBy).toBe('bride')
    expect(again.homeChecks[0].done).toBe(true)
    // 새 필드를 빼면 기존 필드만으로 다시 열린다
    const raw = toPlain(again) as unknown as Record<string, any>
    delete raw.finance.startCashByPerson; delete raw.finance.groomSharePct; delete raw.homeChecks
    for (const t of raw.tasks) { delete t.kind; delete t.decision }
    const back = migrate(raw as Partial<PlannerData>)
    expect(back.finance.startCash).toBe(again.finance.startCash)
    expect(back.tasks.length).toBe(again.tasks.length)
  })
  it('신혼집 자기부담금 항목은 집 정보가 있고 항목이 없을 때 한 번만 생긴다', () => {
    const src = old() as Record<string, any>
    src.homeFund = { ...src.homeFund, deposit: 120_000_000, ownShare: 20_000_000, loanExpected: 100_000_000 }
    const d = migrate(src as Partial<PlannerData>)
    const items = d.budget.items.filter((i) => i.linked === 'homeOwnShare')
    expect(items.length).toBe(1)
    expect(items[0].target).toBe(20_000_000)
    const again = migrate(toPlain(d))
    expect(again.budget.items.filter((i) => i.linked === 'homeOwnShare').length).toBe(1)
  })
})
