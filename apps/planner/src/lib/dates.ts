/** 날짜 문자열(YYYY-MM-DD) ↔ Date 변환과 한국어 표시 (로컬 시간대 기준, 순수 함수) */
import { monthOf } from './months'

export const WEDDING_DATE = '2027-09-11'
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

/** Date → 'YYYY-MM-DD' */
export function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** 'YYYY-MM-DD' → Date (형식이 아니거나 없는 날짜면 undefined) */
export function parseYmd(s: string | undefined | null): Date | undefined {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : undefined
}

/** '2027-09-11' → '2027년 9월 11일 (토)'. 형식이 아니면 원래 문자열 */
export function formatKoDate(s: string, opt: { weekday?: boolean; year?: boolean } = {}): string {
  const d = parseYmd(s)
  if (!d) return s
  const w = opt.weekday === false ? '' : ` (${WEEKDAYS[d.getDay()]})`
  return `${opt.year === false ? '' : `${d.getFullYear()}년 `}${d.getMonth() + 1}월 ${d.getDate()}일${w}`
}

/** 'YYYY-MM' → 그 달 1일 Date */
export const monthStart = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1)

/** Date → 'YYYY-MM' */
export const monthKey = (d: Date) => monthOf(ymd(d))

/** 'YYYY-MM' → '2027년 9월' */
export const formatKoMonth = (m: string) => (/^\d{4}-\d{2}$/.test(m) ? `${Number(m.slice(0, 4))}년 ${Number(m.slice(5, 7))}월` : m)
