import { describe, expect, it } from 'vitest'
import { createDefaults } from './defaults'
import { syncHomeItem } from './home'
import { monthPlan } from './plan'
import type { Task } from './types'

describe('대시보드 이번 달 묶음: 신혼집 자기부담금', () => {
  const doc = () => {
    const d = createDefaults()
    d.homeFund = { ...d.homeFund, deposit: 120_000_000, ownShare: 20_000_000, loanExpected: 100_000_000, ownShareHolder: 'groom', ownShareReady: true }
    syncHomeItem(d)
    return d
  }
  it('날짜가 없으면 자기부담금을 쓸 돈에 띄우지 않고 할 일 "날짜 넣기"만', () => {
    const p = monthPlan(doc(), '2026-12', '2026-12-11')
    expect(p.spend.some((e) => e.item.linked)).toBe(false)
    expect(p.todo[0]).toEqual({ type: 'homeDates' })
  })
  it('날짜를 넣으면 그 달 쓸 돈에 결제로 나오고 "날짜 넣기"는 사라진다', () => {
    const d = doc()
    Object.assign(d.homeFund, { contractAmount: 12_000_000, contractDate: '2026-12-20', balanceDate: '2027-02-26' })
    syncHomeItem(d)
    const p = monthPlan(d, '2026-12', '2026-12-11')
    expect(p.spend.filter((e) => e.item.linked).map((e) => e.type === 'payment' && e.payment.amount)).toEqual([12_000_000])
    expect(p.todo.some((e) => e.type === 'homeDates')).toBe(false)
  })
})

describe('대시보드 이번 달 할 일: 일정(날짜·달) 기준 + 지난 일정 안 끝난 것 맨 위', () => {
  it('세 영역·자금 할 일 중 일정이 이번 달인 것과 지난 것(맨 위), 다음 달은 일정이 다음 달인 것', () => {
    const d = createDefaults()
    const t = (id: string, p: Partial<Task>): Task => ({ id, month: '2030-03', category: '웨딩', name: id, priority: '보통', status: '미확인', due: '', notes: '', ...p })
    d.tasks = [t('now', {}), t('late', { month: '2030-01' }), t('lateMoney', { category: '자금', month: '2030-02' }), t('dueNext', { month: '2030-03', due: '2030-04-05' }),
      t('done', { status: '완료' }), t('skip', { month: '2030-01', status: '해당 없음' }), t('next', { month: '2030-04', category: '이사' })]
    const now = monthPlan(d, '2030-03', '2030-03-15').todo.filter((e) => e.type === 'task').map((e) => e.type === 'task' && e.task.id)
    expect(now).toEqual(['late', 'lateMoney', 'now'])
    const next = monthPlan(d, '2030-04', '2030-03-15').todo.filter((e) => e.type === 'task').map((e) => e.type === 'task' && e.task.id)
    expect(next).toEqual(['dueNext', 'next'])
  })
})
