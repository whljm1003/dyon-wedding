import { describe, expect, it } from 'vitest'
import { monthLabeler, monthSpan, monthText } from './months'

describe('달 표기', () => {
  it('문장 속 한 달: 기준과 같은 해면 월만, 다른 해면 연도까지', () => {
    expect(monthText('2027-09', '2027-03')).toBe('9월')
    expect(monthText('2027-09', '2026-12')).toBe('2027년 9월')
    expect(monthText('', '2026-12')).toBe('')
  })
  it('목록: 같은 해면 월만', () => {
    const l = monthLabeler(['2027-01', '2027-02', '2027-09'])
    expect(['2027-01', '2027-02', '2027-09'].map(l)).toEqual(['1월', '2월', '9월'])
  })
  it('목록: 해가 섞이면 첫 달과 해가 바뀌는 달에만 연도', () => {
    const ms = ['2026-12', '2027-01', '2027-02', '2028-01']
    expect(ms.map(monthLabeler(ms))).toEqual(['2026년 12월', '2027년 1월', '2월', '2028년 1월'])
  })
  it('달 범위: 같은 해는 한 번만, 올해면 연도 없이', () => {
    expect(monthSpan('2027-01', '2027-08', '2026-12')).toBe('2027년 1~8월')
    expect(monthSpan('2027-01', '2027-08', '2027-03')).toBe('1~8월')
    expect(monthSpan('2026-12', '2027-03', '2026-12')).toBe('2026년 12월~2027년 3월')
    expect(monthSpan('2027-05', '2027-05', '2027-01')).toBe('5월')
  })
})
