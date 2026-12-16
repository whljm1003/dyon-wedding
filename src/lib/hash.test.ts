import { describe, expect, it } from 'vitest'
import { parseHash } from '../Planner'

describe('주소 → 화면·탭', () => {
  it('신혼여행은 할 일부터 열고 여행 계획 바로가기는 유지한다', () => {
    expect(parseHash('#honeymoon')).toEqual({ view: 'honeymoon', tab: 'todo' })
    expect(parseHash('#honeymoon/plan')).toEqual({ view: 'honeymoon', tab: 'plan' })
  })
  it('잠깐 있던 체크리스트 탭 주소는 맥락 탭으로: 결혼식 → 업체, 신혼집 → 할 일', () => {
    expect(parseHash('#wedding/checklist')).toEqual({ view: 'wedding', tab: 'vendors' })
    expect(parseHash('#home/checklist')).toEqual({ view: 'home', tab: 'todo' })
    expect(parseHash('#home')).toEqual({ view: 'home', tab: 'todo' })
    expect(parseHash('#home/info')).toEqual({ view: 'home', tab: 'info' })
    expect(parseHash('#home/cost')).toEqual({ view: 'home', tab: 'cost' })
    expect(parseHash('#home/loan')).toEqual({ view: 'home', tab: 'info' })
  })
})
