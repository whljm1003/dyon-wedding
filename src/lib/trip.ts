/** 신혼여행 계획 계산·검증 (순수 함수) */
import { daysBetween } from './months'
import { formatKoDate, parseYmd } from './dates'
import type { TripCandidate, TripPlan } from './types'

/** 확정한 여행지 (확정 id가 없거나 지워졌으면 undefined) */
export const chosenCandidate = (t: TripPlan): TripCandidate | undefined => t.candidates.find((c) => c.id === t.chosenId)

/** 박 수: 두 날짜가 모두 맞고 귀국일이 출발일 이후일 때만 */
export function tripNights(depart: string, ret: string): number | null {
  if (!parseYmd(depart) || !parseYmd(ret)) return null
  const n = daysBetween(depart, ret)
  return n >= 0 ? n : null
}

/** 기간 검증: 귀국일이 출발일보다 앞이면 오류(저장 막음), 결혼식 전에 출발하면 경고 */
export function tripDateIssues(t: Pick<TripPlan, 'departDate' | 'returnDate'>, weddingDate: string) {
  const out: { departDate?: { warning: string }; returnDate?: { error: string } } = {}
  if (t.departDate && t.returnDate && parseYmd(t.departDate) && parseYmd(t.returnDate) && t.returnDate < t.departDate) {
    out.returnDate = { error: '귀국일이 출발일보다 앞이에요' }
  }
  if (t.departDate && weddingDate && t.departDate < weddingDate) out.departDate = { warning: `결혼식(${formatKoDate(weddingDate, { year: false, weekday: false })}) 전에 출발하는 일정이에요` }
  return out
}

/** 여행지 카드용 한 줄 요약 */
export function tripSummary(t: TripPlan): { title: string; sub: string } {
  const c = chosenCandidate(t)
  const n = tripNights(t.departDate, t.returnDate)
  const period = n !== null ? `${n}박 ${n + 1}일` : t.departDate ? '귀국일 미정' : '기간 미정'
  if (c) return { title: c.name, sub: `확정 · ${period}` }
  return { title: '아직 미정', sub: `후보 ${t.candidates.length}곳 · ${period}` }
}
