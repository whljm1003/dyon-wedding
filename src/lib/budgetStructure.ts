/**
 * 예산 구조(대분류·항목명)만 정의한다. 금액은 넣지 않는다 —
 * 이 리포와 배포 번들은 공개이므로 금액은 리포 밖 초기값 JSON으로 가져온다(seed.ts).
 */
import type { BudgetCategory, BudgetItem, CategoryPolicy } from './types'
import { MISC_CATEGORY_ID } from './finance/budget'

type CatDef = [id: string, name: string, policy: CategoryPolicy, detailLater?: boolean]
export const CATEGORY_DEFS: CatDef[] = [
  ['c-ceremony', '결혼식 본식', '확정'],
  ['c-sdm', '스드메 및 웨딩 부대비용', '조정 가능'],
  ['c-gifts', '예물 및 양가 가족', '조정 가능'],
  ['c-invite', '청첩장 및 청모', '조정 가능'],
  ['c-move', '이사 및 입주 부대비용', '조정 가능'],
  ['c-furnish', '신혼 가구·가전', '목표 확정', true],
  ['c-trip', '신혼여행', '목표 확정', true],
  ['c-reserve', '예비비', '조정 가능'],
  [MISC_CATEGORY_ID, '미분류 (옮겨 온 항목)', ''],
]

type ItemDef = [id: string, categoryId: string, name: string, opts?: { undecided?: boolean; notes?: string }]
export const ITEM_DEFS: ItemDef[] = [
  ['i-venue', 'c-ceremony', '문학의집 야외 결혼식', { notes: '본식 계약에 포함된 항목은 다른 대분류에서 "본식 계약 포함"으로 표시' }],
  ['i-sdm-pkg', 'c-sdm', '스드메 패키지'],
  ['i-sdm-extra', 'c-sdm', '헬퍼비·원본·드레스 추가금'],
  ['i-groom-suit', 'c-sdm', '신랑 예복'],
  ['i-snap', 'c-sdm', '본식 스냅'],
  ['i-video', 'c-sdm', '본식 영상'],
  ['i-ring', 'c-gifts', '웨딩링'],
  ['i-meeting', 'c-gifts', '상견례'],
  ['i-hanbok', 'c-gifts', '양가 어머님 한복 대여'],
  ['i-parents-hair', 'c-gifts', '양가 혼주 헤어·메이크업'],
  ['i-father-suit', 'c-gifts', '양가 아버님 예복', { notes: '기존 정장 활용 예정' }],
  ['i-yedan', 'c-gifts', '예단', { undecided: true }],
  ['i-ham', 'c-gifts', '함', { undecided: true }],
  ['i-parents-gift', 'c-gifts', '부모님 선물', { undecided: true }],
  ['i-paper-inv', 'c-invite', '종이 청첩장'],
  ['i-mobile-inv', 'c-invite', '모바일 청첩장'],
  ['i-groom-party', 'c-invite', '신랑 청첩장 모임'],
  ['i-bride-party', 'c-invite', '신부 청첩장 모임'],
  ['i-thanks', 'c-invite', '답례품 및 사례비'],
  ['i-broker', 'c-move', '부동산 중개수수료'],
  ['i-moving', 'c-move', '이사 비용'],
  ['i-move-etc', 'c-move', '기타 입주 비용'],
  ['i-furnish', 'c-furnish', '신혼 가구·가전 (세부 추후)', { notes: '가전·가구·주방용품·생활용품 · 필요시 카드 무이자 할부' }],
  ['i-trip', 'c-trip', '신혼여행 (세부 추후)', { notes: '항공·숙박·식비·교통·관광·보험·기타' }],
  ['i-reserve-outdoor', 'c-reserve', '야외 결혼식 추가 비용'],
  ['i-reserve-loan', 'c-reserve', '전세대출·보증보험 관련 비용'],
  ['i-reserve-etc', 'c-reserve', '기타 예상 외 지출'],
]

/** 기존 wedding[] 항목 이름 → 새 항목 */
export const LEGACY_WEDDING_MAP: Record<string, string> = {
  '예식장 계약서 합계': 'i-venue',
  '스드메': 'i-sdm-pkg',
  '본식 스냅·영상': 'i-snap',
  '웨딩링': 'i-ring',
  '추가 장식·우천 대비': 'i-reserve-outdoor',
  '예비비': 'i-reserve-etc',
  '신혼여행': 'i-trip',
}
/** 기존 항목 중 새 항목과 1:1로 맞지 않아 같은 대분류에 별도 항목으로 두는 것 */
export const LEGACY_WEDDING_SEPARATE: Record<string, string> = {
  '청첩장·답례품': 'c-invite',
}
/** 기존 home[] 소비성 행 이름 → 새 예산 항목 (D5: 예산으로 일원화) */
export const LEGACY_HOME_MAP: Record<string, string> = {
  '중개보수': 'i-broker',
  '이사 비용': 'i-moving',
  '필수 가구·가전': 'i-furnish',
  '전세대출 비용·보증료': 'i-reserve-loan',
  '입주 청소·수리·설치': 'i-move-etc',
}

export const structureCategories = (): BudgetCategory[] =>
  CATEGORY_DEFS.map(([id, name, policy, detailLater], i) => ({ id, name, order: id === MISC_CATEGORY_ID ? 999 : i, saving: '', base: '', adjusted: '', policy, detailLater: !!detailLater, notes: '' }))

export const structureItems = (): BudgetItem[] =>
  ITEM_DEFS.map(([id, categoryId, name, o], i) => ({
    id, categoryId, name, order: i, target: '', estimate: '', contract: '',
    confirmed: false, undecided: !!o?.undecided, coveredByVenue: false, vendorId: '', payments: [], status: '미확인', notes: o?.notes ?? '',
  }))
