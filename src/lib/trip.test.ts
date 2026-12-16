import { describe, expect, it } from 'vitest'
import { defaultTrip, normalizeTrip } from './budgetMigrate'
import { createDefaults } from './defaults'
import { migrate, toPlain } from './migrate'
import { chosenCandidate, tripDateIssues, tripNights, tripSummary } from './trip'
import type { PlannerData, TripPlan } from './types'

const plan = (p: Partial<TripPlan> = {}): TripPlan => ({ ...defaultTrip(), ...p })
const cand = (id: string, name: string) => ({ id, name, notes: '', cost: '' as const, pros: '' })

describe('신혼여행 계획', () => {
  it('박 수는 두 날짜가 맞을 때만', () => {
    expect(tripNights('2027-09-13', '2027-09-20')).toBe(7)
    expect(tripNights('2027-09-13', '2027-09-13')).toBe(0)
    expect(tripNights('2027-09-20', '2027-09-13')).toBeNull()
    expect(tripNights('', '2027-09-13')).toBeNull()
  })
  it('귀국일이 앞이면 오류, 결혼식 전 출발은 경고', () => {
    expect(tripDateIssues({ departDate: '2027-09-20', returnDate: '2027-09-13' }, '2027-09-11').returnDate?.error).toBeTruthy()
    expect(tripDateIssues({ departDate: '2027-09-05', returnDate: '2027-09-13' }, '2027-09-11').departDate?.warning).toBe('결혼식(9월 11일) 전에 출발하는 일정이에요')
    // 결혼식 날짜를 바꾸면 안내 문구도 따라간다 (하드코딩 금지)
    expect(tripDateIssues({ departDate: '2028-04-01', returnDate: '2028-04-08' }, '2028-04-15').departDate?.warning).toBe('결혼식(4월 15일) 전에 출발하는 일정이에요')
    expect(tripDateIssues({ departDate: '2027-09-12', returnDate: '2027-09-19' }, '2027-09-11')).toEqual({})
  })
  it('확정지·요약', () => {
    const t = plan({ candidates: [cand('a', '발리'), cand('b', '하와이')] })
    expect(tripSummary(t)).toEqual({ title: '아직 미정', sub: '후보 2곳 · 기간 미정' })
    const chosen = { ...t, chosenId: 'b', departDate: '2027-09-12', returnDate: '2027-09-19' }
    expect(chosenCandidate(chosen)?.name).toBe('하와이')
    expect(tripSummary(chosen)).toEqual({ title: '하와이', sub: '확정 · 7박 8일' })
    expect(chosenCandidate({ ...t, chosenId: 'gone' })).toBeUndefined()
  })
})

describe('신혼여행 계획 마이그레이션', () => {
  it('trip 필드가 없는 옛 문서는 빈 기본값을 받고, 다른 필드는 그대로', () => {
    const raw = toPlain(createDefaults()) as unknown as Record<string, unknown>
    delete raw.trip
    const before = structuredClone(raw)
    const m = migrate(raw as Partial<PlannerData>)
    expect(m.trip).toEqual(defaultTrip())
    expect(m.tripTasks).toEqual(before.tripTasks)
    expect(m.budget).toEqual((before as unknown as PlannerData).budget)
  })
  it('일부만 있는 trip은 빠진 값만 채우고 있는 값·모르는 필드는 유지', () => {
    const t = normalizeTrip({ candidates: [{ id: 'x', name: '발리' } as never], chosenId: 'x', future: 1 } as never)
    expect(t).toMatchObject({ chosenId: 'x', departDate: '', returnDate: '', future: 1 })
    expect(t.candidates[0]).toEqual({ id: 'x', name: '발리', notes: '', cost: '', pros: '' })
  })
  it('멱등', () => {
    const once = toPlain(migrate({ ...toPlain(createDefaults()), trip: { candidates: [cand('a', '발리')], chosenId: 'a', departDate: '2027-09-12', returnDate: '' } } as never))
    expect(toPlain(migrate(structuredClone(once)))).toEqual(once)
  })
})

describe('신혼여행 준비 목록 통합', () => {
  it('기존 메모와 완료 상태를 유지하고 다시 불러와도 수정·삭제를 유지한다', () => {
    const raw = { tasks: [], tripTasks: [
      { id: 'trip0', name: '여권 재발급', notes: '수령 완료', done: true },
      { id: 'trip1', name: '숙소 비교', notes: '', done: false },
    ] }
    const d = migrate(raw)
    expect(d.tripTasks).toEqual([])
    expect(d.tasks.find(t => t.id === 'trip0')).toMatchObject({
      name: '여권 재발급', notes: '수령 완료', category: '신혼여행', status: '완료', priority: '보통', month: '', due: '',
    })
    const item = d.tasks.find(t => t.id === 'trip1')!
    expect(item.status).toBe('미확인')
    Object.assign(item, { name: '숙소 결정', kind: '정할 일', priority: '높음', due: '2027-02-12', month: '2027-02' })
    d.tasks = d.tasks.filter(t => t.id !== 'trip0')
    expect(migrate(toPlain(d)).tasks).toEqual(d.tasks)
  })

  it('기존 일반 할 일과 ID가 겹쳐도 두 항목 모두 유지한다', () => {
    const t = createDefaults().tasks[0]
    const d = migrate({ tasks: [t], tripTasks: [{ id: t.id, name: '보험', notes: '', done: false }] })
    expect(new Set(d.tasks.map(x => x.id)).size).toBe(d.tasks.length)
    expect(d.tasks).toContainEqual(t)
    expect(d.tasks.find(x => x.name === '보험')?.category).toBe('신혼여행')
    expect(migrate(d).tasks).toEqual(d.tasks)
  })
})
