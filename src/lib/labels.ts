/**
 * 화면 이름·설명과 앱 이름을 한 곳에서 관리한다.
 * 메뉴 이름을 바꾸려면 여기 VIEW_LABELS만 고치면 메뉴·제목·화면 사이 연결 버튼에 모두 반영된다.
 */
import type { ViewKey } from './types'

export const APP_NAME = { prefix: 'dyon', name: 'Wedding planner' } as const

export const VIEW_LABELS: Record<ViewKey, string> = {
  overview: '대시보드',
  monthly: '체크리스트',
  wedding: '예산',
  funds: '자금',
  honeymoon: '신혼여행',
  home: '신혼집',
  vendors: '업체',
}

/** 모바일 하단 탭의 짧은 이름 */
export const TAB_LABELS: Record<ViewKey, string> = { ...VIEW_LABELS }

/** 머리말 [제목, 한 줄 설명] — 설명은 화면당 한 줄 */
export const VIEW_TITLES: Record<ViewKey, [string, string]> = {
  overview: ['오늘의 준비 현황', ''],
  monthly: ['체크리스트', '달마다 정할 일·할 일·쓸 돈을 챙겨요.'],
  wedding: [VIEW_LABELS.wedding, '어디에 얼마를 쓸지 봐요.'],
  funds: [VIEW_LABELS.funds, '얼마 모았고 얼마 더 모아야 하는지 봐요.'],
  honeymoon: [VIEW_LABELS.honeymoon, '어디로, 언제 갈지 정하고 준비해요.'],
  home: [VIEW_LABELS.home, '전세 계약·잔금·대출을 챙겨요.'],
  vendors: ['업체 관리', '연락처·견적·진행 상태를 기록해요.'],
}

/** 다른 화면 안내 문구에서 가리킬 때 쓰는 이름 */
export const LINK_LABELS = {
  wedding: VIEW_LABELS.wedding,
  funds: VIEW_LABELS.funds,
} as const
