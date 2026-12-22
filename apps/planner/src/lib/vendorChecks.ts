import { DEFAULTS } from './defaults'
import type { PlannerData, Vendor, VendorCheck } from './types'

/**
 * 업체마다 계약 전 확인(오너 2026-12-14). 틀 = 예전 '업체 계약 전 확인' 묶음 항목(data.checks, 비면 기본 4개).
 * 업체에 checklist가 없으면 틀을 미체크로 보여 주고, 처음 바꿀 때 그 업체에 저장한다. 예전 묶음 데이터(checks·checkDone)는 건드리지 않는다.
 */
export const vendorTemplate = (d: Pick<PlannerData, 'checks'>): string[] => (d.checks?.length ? d.checks : DEFAULTS.checks)
const fromTemplate = (tpl: string[]): VendorCheck[] => tpl.map((text, i) => ({ id: `tpl-${i}`, text, done: false }))

export function vendorChecks(v: Pick<Vendor, 'checklist'>, d: Pick<PlannerData, 'checks'>): VendorCheck[] {
  return v.checklist ?? fromTemplate(vendorTemplate(d))
}
export function vendorCheckProgress(v: Pick<Vendor, 'checklist'>, d: Pick<PlannerData, 'checks'>) {
  const l = vendorChecks(v, d)
  return { done: l.filter((x) => x.done).length, total: l.length }
}
/** 그 업체의 체크리스트를 바꾼다(없으면 틀로 먼저 채움) */
export function editVendorChecks(d: PlannerData, vendorId: string, fn: (l: VendorCheck[]) => void) {
  const v = d.vendors.find((x) => x.id === vendorId)
  if (!v) return
  if (!v.checklist) v.checklist = fromTemplate(vendorTemplate(d))
  fn(v.checklist)
}
/** 새 업체: 틀을 미체크로 넣어 둔다 */
export const newVendorChecklist = (d: Pick<PlannerData, 'checks'>): VendorCheck[] => fromTemplate(vendorTemplate(d))
