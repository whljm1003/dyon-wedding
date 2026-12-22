import type { Task } from './types'

/** 끝난 할 일 (완료·해당 없음) */
export const isClosedTask = (t: Task) => t.status === '완료' || t.status === '해당 없음'

/** 밀린 할 일: 지난달까지의 달에 있었는데 아직 끝나지 않은 일 */
export const isOverdueTask = (t: Task, thisMonth: string) => !isClosedTask(t) && !!t.month && t.month < thisMonth

const RANK: Record<string, number> = { 최우선: 0, 높음: 1 }

/**
 * 지금 챙길 일 (대시보드·체크리스트가 같은 기준): 밀린 할 일 + 끝나지 않은 최우선·높음 할 일.
 * 밀린 일이 먼저, 그다음 마감이 빠른 순, 우선순위 순
 */
export function tasksToAttend(tasks: Task[], thisMonth: string): Task[] {
  return tasks
    .filter((t) => !isClosedTask(t) && (isOverdueTask(t, thisMonth) || t.priority in RANK))
    .sort((a, b) =>
      Number(isOverdueTask(b, thisMonth)) - Number(isOverdueTask(a, thisMonth))
      || (a.due || '9999').localeCompare(b.due || '9999')
      || (RANK[a.priority] ?? 2) - (RANK[b.priority] ?? 2)
      || a.month.localeCompare(b.month))
}

/** '안 해도 됨' = 기존 상태 '해당 없음'(삭제 아님). 진행률·밀린 일에서 빠진다 */
export const SKIPPED = '해당 없음'

/** 할 일들을 그 달로 옮긴다. 되돌리기용으로 원래 달을 돌려준다 */
export function moveTasks(tasks: Task[], ids: string[], month: string): Record<string, string> {
  const prev: Record<string, string> = {}
  for (const t of tasks) if (ids.includes(t.id)) { prev[t.id] = t.month; t.month = month }
  return prev
}

/**
 * 지난 일정을 이번 달로: 달을 바꾸고, 이미 지난 날짜는 비운다(그 달 안 일정으로).
 * 되돌리기용으로 원래 달·날짜를 돌려준다.
 */
export function moveLateTo(tasks: Task[], ids: string[], month: string, today: string): Record<string, { month: string; due: string }> {
  const prev: Record<string, { month: string; due: string }> = {}
  for (const t of tasks) if (ids.includes(t.id)) {
    prev[t.id] = { month: t.month, due: t.due }
    t.month = month
    if (t.due && t.due < today) t.due = ''
  }
  return prev
}

/** 할 일들을 '안 해도 됨'으로. 되돌리기용으로 원래 상태를 돌려준다 */
export function skipTasks(tasks: Task[], ids: string[]): Record<string, string> {
  const prev: Record<string, string> = {}
  for (const t of tasks) if (ids.includes(t.id)) { prev[t.id] = t.status; t.status = SKIPPED }
  return prev
}
