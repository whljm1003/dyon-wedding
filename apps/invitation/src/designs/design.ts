import { createContext, useContext } from 'react'
import { CLASSIC, type Look } from '../guest/paint'

export type DesignId = 1 | 2 | 3 | 4
export const DESIGNS: { id: DesignId; name: string; about: string }[] = [
  { id: 1, name: '시집 한 권', about: '남색 표지의 얇은 시집. 답장은 엽서에 동그라미를 칩니다.' },
  { id: 2, name: '흑백 사진집', about: '사진이 화면을 가득 채우고, 글자는 가늘고 큽니다.' },
  { id: 3, name: '활판 포스터', about: '굵은 글자와 초록, 분홍 색 덩어리입니다.' },
  { id: 4, name: '초록 봉투 편지', about: '세 번 접은 편지지에 이름을 세로로 썼습니다.' },
]

export const LOOKS: Record<DesignId, Look> = {
  1: { cover: '#27457f', ink: '#ffffff', fiber: '#eef1f7', type: '"Nanum Myeongjo", serif', frame: false },
  2: { cover: '#161616', ink: '#f6f6f4', fiber: '#eeeeea', type: '"Noto Serif KR", serif', frame: false },
  3: { cover: '#17463a', ink: '#f3b9c3', fiber: '#ffffff', type: '"Hahmlet", serif', frame: false },
  4: CLASSIC,
}

export const Design = createContext<DesignId>(2)
export const useDesign = () => useContext(Design)
