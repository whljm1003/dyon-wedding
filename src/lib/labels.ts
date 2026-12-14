/**
 * 화면 이름·설명과 앱 이름을 한 곳에서 관리한다.
 * 메뉴 이름을 바꾸려면 여기 VIEW_LABELS만 고치면 메뉴·제목·화면 사이 연결 버튼에 모두 반영된다.
 */
import type { ViewKey } from './types'

export const APP_NAME = { prefix: 'dyon', name: 'Wedding planner' } as const

export const VIEW_LABELS: Record<ViewKey, string> = {
  overview: '대시보드',
  wedding: '결혼식 준비',
  honeymoon: '신혼여행 준비',
  home: '신혼집 준비',
  money: '돈 자세히',
}

/** 모바일 하단 탭의 짧은 이름 */
export const TAB_LABELS: Record<ViewKey, string> = { overview: '대시보드', wedding: '결혼식', honeymoon: '신혼여행', home: '신혼집', money: '돈' }

/** 머리말 [제목, 한 줄 설명] — 영역 화면의 설명은 화면이 '할 일 n/m 완료 · 드는 돈 …' 요약으로 바꿔 넣는다 */
export const VIEW_TITLES: Record<ViewKey, [string, string]> = {
  overview: ['오늘의 준비 현황', ''],
  wedding: [VIEW_LABELS.wedding, ''],
  honeymoon: [VIEW_LABELS.honeymoon, ''],
  home: [VIEW_LABELS.home, ''],
  money: [VIEW_LABELS.money, '가진 돈 · 매달 저축 · 쓴 돈 · 축의금 예상'],
}

/** 다른 화면 안내 문구에서 가리킬 때 쓰는 이름 */
export const LINK_LABELS = {
  wedding: VIEW_LABELS.wedding,
  funds: VIEW_LABELS.money,
} as const
