import { describe, expect, it } from 'vitest'
import { isOverdueTask, moveLateTo, moveTasks, skipTasks, tasksToAttend } from './tasks'
import { monthStats } from '../components/MonthCard'
import type { Task } from './types'

const t = (id: string, month: string, p: Partial<Task> = {}): Task => ({ id, month, category: '웨딩', name: id, priority: '보통', status: '미확인', due: '', notes: '', ...p })

describe('밀린 할 일·지금 챙길 일', () => {
  it('지난달까지의 끝나지 않은 일만 밀린 일', () => {
    expect(isOverdueTask(t('a', '2026-11'), '2026-12')).toBe(true)
    expect(isOverdueTask(t('b', '2026-11', { status: '완료' }), '2026-12')).toBe(false)
    expect(isOverdueTask(t('c', '2026-11', { status: '해당 없음' }), '2026-12')).toBe(false)
    expect(isOverdueTask(t('d', '2026-12'), '2026-12')).toBe(false)
  })
  it('밀린 일이 먼저, 그다음 높은 우선순위(마감 순)', () => {
    const r = tasksToAttend([t('hi', '2027-01', { priority: '높음', due: '2027-01-05' }), t('old', '2026-10'), t('low', '2027-01'), t('top', '2027-02', { priority: '최우선' })], '2026-12')
    expect(r.map((x) => x.id)).toEqual(['old', 'hi', 'top'])
  })
})

describe('체크리스트 밀린 일: 이번 달로 옮기기·안 해도 됨', () => {
  const t = (id: string, month: string, status = '미확인'): Task => ({ id, month, category: '웨딩', name: id, priority: '보통', status, due: '', notes: '' })
  void t
  it('이번 달로 옮기면 밀린 일에서 빠지고, 되돌리기용 원래 달을 돌려준다', () => {
    const list = [t('a', '2026-10'), t('b', '2026-11'), t('c', '2026-12')]
    const prev = moveTasks(list, ['a', 'b'], '2026-12')
    expect(prev).toEqual({ a: '2026-10', b: '2026-11' })
    expect(list.filter((x) => isOverdueTask(x, '2026-12'))).toEqual([])
  })
  it("'안 해도 됨'은 지우지 않고 상태(해당 없음)로: 밀린 일·진행률에서 빠진다(기존 문서의 '해당 없음'도 같게 읽힘)", () => {
    const list = [t('a', '2026-11'), t('b', '2026-12'), t('c', '2026-12', '완료'), t('d', '2026-12', '해당 없음')]
    const prev = skipTasks(list, ['a', 'b'])
    expect(prev).toEqual({ a: '미확인', b: '미확인' })
    expect(list.length).toBe(4)
    expect(list.filter((x) => isOverdueTask(x, '2026-12'))).toEqual([])
    expect(monthStats(list, '2026-12')).toEqual({ total: 1, done: 1, pct: 100 })
  })
})

describe('지난 일 이번 달로 (대시보드 버튼)', () => {
  it('달을 이번 달로, 지난 날짜는 비우고, 되돌리기용 원래 값을 돌려준다', () => {
    const t = (id: string, month: string, due = ''): Task => ({ id, month, due, category: '웨딩', name: id, priority: '보통', status: '미확인', notes: '' })
    const list = [t('a', '2026-10'), t('b', '2026-11', '2026-11-03'), t('c', '2026-10')]
    const prev = moveLateTo(list, ['a', 'b'], '2026-12', '2026-12-14')
    expect(list.map((x) => [x.month, x.due])).toEqual([['2026-12', ''], ['2026-12', ''], ['2026-10', '']])
    expect(prev).toEqual({ a: { month: '2026-10', due: '' }, b: { month: '2026-11', due: '2026-11-03' } })
  })
})
