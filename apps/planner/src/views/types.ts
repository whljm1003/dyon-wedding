import type { PlannerData } from '../lib/types'

export interface UpdateOptions {
  /** 결제 '냈어요'에 따른 가진 돈 자동 조정을 하지 않음 (초기값 가져오기 등) */
  noCashAdjust?: boolean
}

export interface ViewProps {
  data: PlannerData
  update: (fn: (d: PlannerData) => void, opt?: UpdateOptions) => void
  toast: (msg: string) => void
}

/** 할 일 완료 체크 */
export const toggleTask = (update: ViewProps['update'], id: string, done: boolean) =>
  update((d) => { const t = d.tasks.find((x) => x.id === id); if (t) t.status = done ? '완료' : '진행 중' })
