import { describe, expect, it } from 'vitest'
import { parseHash } from '../Planner'

describe('주소 → 화면·탭', () => {
  it('잠깐 있던 체크리스트 탭 주소는 맥락 탭으로: 결혼식 → 업체, 신혼집 → 계약', () => {
    expect(parseHash('#wedding/checklist')).toEqual({ view: 'wedding', tab: 'vendors' })
    expect(parseHash('#home/checklist')).toEqual({ view: 'home', tab: 'contract' })
    expect(parseHash('#home/loan')).toEqual({ view: 'home', tab: 'loan' })
  })
})
