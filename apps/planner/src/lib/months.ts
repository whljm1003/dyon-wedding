/** 'YYYY-MM' 문자열 연산 (시간대 영향 없음) */

export const monthOf = (date: string) => (date ? date.slice(0, 7) : '')

export function addMonths(month: string, k: number): string {
  const [y, m] = month.split('-').map(Number)
  const idx = y * 12 + (m - 1) + k
  const ny = Math.floor(idx / 12)
  const nm = (idx % 12) + 1
  return `${ny}-${String(nm).padStart(2, '0')}`
}

/** a부터 b까지(포함) 월 목록. a > b면 빈 배열 */
export function monthRange(a: string, b: string): string[] {
  const out: string[] = []
  if (!a || !b || a > b) return out
  for (let m = a; m <= b; m = addMonths(m, 1)) out.push(m)
  return out
}

/**
 * 사람이 읽는 달 표기 (화면 전체에서 이것만 쓴다)
 * - 문장 속 한 달: 기준 달(보통 오늘)과 같은 해면 '9월', 다른 해면 '2027년 9월'
 * - 여러 달 목록: 모두 같은 해면 '9월'. 해가 섞이면 목록 첫 달과 해가 바뀌는 달에만 연도를 붙인다
 *   ('2026년 12월', '2027년 1월', '2월', '3월' …)
 */
export function monthText(m: string, ref: string = monthOf(todayStr())): string {
  if (!m) return ''
  const [y, mo] = m.split('-')
  return ref && ref.slice(0, 4) === y ? `${Number(mo)}월` : `${y}년 ${Number(mo)}월`
}

/** 목록용 표기 함수: monthLabeler(rows.map(r => r.month))(m) */
export function monthLabeler(months: string[]): (m: string) => string {
  const sorted = [...new Set(months.filter(Boolean))].sort()
  const mixed = new Set(sorted.map((m) => m.slice(0, 4))).size > 1
  const withYear = new Set<string>()
  if (mixed) sorted.forEach((m, i) => { if (i === 0 || m.slice(0, 4) !== sorted[i - 1].slice(0, 4)) withYear.add(m) })
  return (m) => {
    if (!m) return ''
    const [y, mo] = m.split('-')
    return withYear.has(m) ? `${y}년 ${Number(mo)}월` : `${Number(mo)}월`
  }
}

/** 달 범위: 같은 해면 '2027년 1~8월'(올해면 '1~8월'), 해가 다르면 '2026년 12월~2027년 3월' */
export function monthSpan(a: string, b: string, ref: string = monthOf(todayStr())): string {
  if (!a || !b || a === b) return monthText(a || b, ref)
  if (a.slice(0, 4) !== b.slice(0, 4)) return `${longMonth(a)}~${longMonth(b)}`
  return `${monthText(a, ref).replace(/월$/, '')}~${Number(b.slice(5, 7))}월`
}

export const longMonth = (m: string) => {
  const [y, mo] = m.split('-')
  return `${y}년 ${Number(mo)}월`
}

/** 로컬 날짜 YYYY-MM-DD */
export function todayStr(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** 두 날짜(YYYY-MM-DD) 사이 일수 */
export function daysBetween(a: string, b: string): number {
  const t = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)))
  return Math.round((t(b) - t(a)) / 86400000)
}

/** 배열의 마지막 원소 (Array.prototype.at 대신 — 구형 iOS Safari 호환) */
export const lastOf = <T,>(a: readonly T[]): T | undefined => a[a.length - 1]
