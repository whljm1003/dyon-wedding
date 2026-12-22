import { describe, expect, it } from 'vitest'
import { calendarEvents, daySummary, eventsByDate } from './calendar'
import { formatKoDate, formatKoMonth, monthKey, parseYmd, ymd } from './dates'
import { budget, item, pay } from './finance/testkit'
import type { Task } from './types'

const task = (id: string, due: string, status = '미확인'): Task => ({ id, month: due.slice(0, 7), category: '웨딩', name: id, priority: '보통', status, due, notes: '' })

describe('날짜 변환', () => {
  it('YYYY-MM-DD ↔ Date (로컬)', () => {
    expect(ymd(new Date(2027, 8, 11))).toBe('2027-09-11')
    expect(parseYmd('2027-09-11')?.getDate()).toBe(11)
    expect(parseYmd('2027-02-30')).toBeUndefined()
    expect(parseYmd('2027/09/11')).toBeUndefined()
    expect(parseYmd('')).toBeUndefined()
    expect(monthKey(new Date(2027, 0, 31))).toBe('2027-01')
  })
  it('한국어 표시', () => {
    expect(formatKoDate('2027-09-11')).toBe('2027년 9월 11일 (토)')
    expect(formatKoDate('2027-09-11', { year: false, weekday: false })).toBe('9월 11일')
    expect(formatKoDate('잘못된 값')).toBe('잘못된 값')
    expect(formatKoMonth('2027-01')).toBe('2027년 1월')
  })
})

describe('일정 달력 이벤트', () => {
  const data = {
    tasks: [task('a', '2027-09-03'), task('b', '2027-09-03', '완료'), task('c', ''), task('d', '2027-10-01')],
    budget: budget([
      item('venue', { name: '본식', payments: [
        pay({ id: 'p1', kind: '잔금', amount: 1_000_000, dueDate: '2027-09-03' }),
        pay({ id: 'p2', kind: '계약금', amount: 500_000, paid: true, paidDate: '2027-09-01', dueDate: '2027-08-20' }),
        pay({ id: 'p3', kind: '기타', amount: 1, paid: true }),
      ] }),
    ]),
  }
  it('그 달의 마감 할 일·결제(완료는 실제 결제일)·결혼식만 모은다', () => {
    const ev = calendarEvents(data, '2027-09')
    expect(ev.map((e) => [e.date, e.kind, e.id])).toEqual([
      ['2027-09-01', 'payment', 'p-p2'],
      ['2027-09-03', 'payment', 'p-p1'],
      ['2027-09-03', 'task', 't-a'],
      ['2027-09-03', 'task', 't-b'],
      ['2027-09-11', 'wedding', 'wedding'],
    ])
  })
  it('날짜 없는 할 일·결제는 달력에 넣지 않는다', () => {
    const ev = calendarEvents(data)
    expect(ev.some((e) => e.id === 't-c' || e.id === 'p-p3')).toBe(false)
  })
  it('날짜 칸 요약', () => {
    const m = eventsByDate(calendarEvents(data, '2027-09'))
    expect(daySummary(m.get('2027-09-03'))).toEqual({ tasks: 2, tasksOpen: 1, payments: 1, paymentsOpen: 1, wedding: false })
    expect(daySummary(m.get('2027-09-11')).wedding).toBe(true)
    expect(daySummary(undefined).tasks).toBe(0)
  })
})
