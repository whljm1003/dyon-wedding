import { buildBudget, normalizeBudget, normalizeFinance, normalizeHomeFund, normalizeTrip } from './budgetMigrate'
import { createDefaults, DEFAULTS } from './defaults'
import { homeItem, syncHomeItem } from './home'
import { defaultVenueGuests, syncGuestItem } from './guests'
import type { PlannerData } from './types'

/**
 * 저장된 데이터(또는 백업 파일)를 현재 기본 구조에 맞춰 보정.
 * - 기존 필드(wedding·venue·home·vendors·target)는 읽기만 하고 바꾸지 않는다.
 * - 새 필드(budget·finance·homeFund)가 없으면 만들고, 있으면 빠진 값만 채운다.
 *   budget은 반드시 저장된 wedding·home에서 만든다(기본값의 예산으로 덮어쓰지 않음).
 */
export function migrate(raw: Partial<PlannerData> | undefined | null): PlannerData {
  const src = raw ?? {}
  const data: PlannerData = Object.assign(createDefaults(), src)

  // null 방어: 목록 필드가 배열이 아니면(null 등) 앱이 열리도록 비운다. 정상 문서에는 영향 없음
  //   사용자 목록은 빈 목록으로, 고정 점검표(safety·checks)는 기본 문구로. 목록 안의 null 칸도 뺀다.
  const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? v.filter((x) => x != null) : [])
  data.tasks = list(data.tasks)
  data.wedding = list(data.wedding)
  data.venue = list(data.venue)
  data.home = list(data.home)
  data.vendors = list(data.vendors)
  if (!Array.isArray(data.safety)) data.safety = structuredClone(DEFAULTS.safety)
  if (!Array.isArray(data.checks)) data.checks = structuredClone(DEFAULTS.checks)

  // 기본 할 일 중 빠진 항목 추가 (이름 기준) — 기존 동작 유지
  const names = new Set(data.tasks.map((t) => t.name))
  for (const t of DEFAULTS.tasks) if (!names.has(t.name)) data.tasks.push(structuredClone(t))

  if (!Array.isArray(data.tripTasks) || data.tripTasks.length === 0) data.tripTasks = structuredClone(DEFAULTS.tripTasks)
  if (!Array.isArray(data.safeDone)) data.safeDone = []
  if (!Array.isArray(data.checkDone)) data.checkDone = []

  if (!data.wedding.some((x) => x.name === '신혼여행')) {
    const reserve = data.wedding.find((x) => x.name === '예비비')
    if (reserve && Number(reserve.budget) === 2809000) reserve.budget = 1809000
    data.wedding.push(structuredClone(DEFAULTS.wedding.find((x) => x.name === '신혼여행')!))
  }

  // ── 새 필드 (한 번만 생성, 이후에는 보정만) ──
  data.budget = src.budget ? normalizeBudget(src.budget) : buildBudget(data.wedding, data.home)
  data.finance = normalizeFinance(src.finance)
  data.homeFund = normalizeHomeFund(src.homeFund, data.home)
  data.trip = normalizeTrip(src.trip)
  // 새 필드(2026-12-11): 신혼집 체크리스트 — 없으면 기본 항목. 다른 필드는 있으면 그대로 읽는다(추가만)
  data.homeChecks = Array.isArray(src.homeChecks) ? src.homeChecks.filter((x) => x != null) : structuredClone(DEFAULTS.homeChecks)
  // 신혼집 자기부담금을 예산에 넣기(오너 결정): 아직 집 항목이 없을 때 한 번만 만든다. 이후에는 신혼집 화면에서 저장할 때 맞춘다
  if (!homeItem(data)) syncHomeItem(data)
  // 하객 수(축의금 예상 인원): 계약 인원이 없으면 계약서 뷔페 수량으로, 하객 추가분 항목을 맞춘다(계약서 수량은 건드리지 않음)
  if (data.budget.venueGuests === undefined) data.budget.venueGuests = defaultVenueGuests(data)
  syncGuestItem(data)
  return data
}

/** Firestore는 undefined·배열 구멍을 싫어하므로 JSON 왕복으로 정리 */
export const toPlain = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
