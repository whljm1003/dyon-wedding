import type { WonOrBlank } from './types'

/** 미입력('')·undefined·NaN은 0, 그 외는 원 단위 정수 */
export const won = (v: WonOrBlank | number | null | undefined): number => {
  if (v === '' || v == null) return 0
  const n = Number(v)
  return Number.isFinite(n) ? Math.round(n) : 0
}

export const isBlank = (v: unknown) => v === '' || v == null

/** 표시용: 필요한 금액이 한도를 넘는 만큼 (한도 미입력이면 0) */
export const overBy = (need: number, limit: WonOrBlank | number | null | undefined) => (isBlank(limit) ? 0 : Math.max(0, need - won(limit)))

/** 12345000 → "12,345,000" */
export const commas = (n: number) => Math.round(n).toLocaleString('ko-KR')


/**
 * 화면의 모든 금액: 원 단위 전체 금액(오너 결정 2026-12-11, '.1만' 같은 약식 표기 쓰지 않음)
 * 12345000 → "12,345,000원", 0 → "0원", -7654000 → "−7,654,000원", 미입력 → "—"
 */
export function fmtWon(v: WonOrBlank | number | null | undefined): string {
  if (isBlank(v)) return '—'
  const n = won(v)
  return (n < 0 ? '−' : '') + commas(Math.abs(n)) + '원'
}

/** 그래프의 좁은 라벨 전용: 만 원 단위 정수(소수점 없음, 반올림). 23,000,000 → "2,300", 309,000 → "31", -7,654,000 → "−765" */
export function fmtManShort(v: number): string {
  const r = Math.round(won(v) / 1e4)
  return (r < 0 ? '−' : '') + commas(Math.abs(r))
}

/** 정확한 원 단위: 12345000 → "12,345,000원" (계약·결제 금액 옆에 작게 붙일 때) */
export const fmtExact = (v: WonOrBlank | number | null | undefined) => (isBlank(v) ? '' : commas(won(v)) + '원')


/** 읽기 쉬운 한국어 금액: 250000000 → "2억 5,000만 원", 12345000 → "1,234만 5,000원", 15000000 → "1,500만 원" */
export function fmtKorean(v: WonOrBlank | number | null | undefined): string {
  if (isBlank(v)) return ''
  const n = won(v)
  if (n === 0) return '0원'
  const eok = Math.floor(n / 1e8)
  const man = Math.floor((n % 1e8) / 1e4)
  const rest = n % 1e4
  const parts: string[] = []
  if (eok) parts.push(`${eok.toLocaleString('ko-KR')}억`)
  if (man) parts.push(`${man.toLocaleString('ko-KR')}만`)
  if (rest) parts.push(`${rest.toLocaleString('ko-KR')}원`)
  return rest ? parts.join(' ') : parts.join(' ') + ' 원'
}
