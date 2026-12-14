import { toast } from 'sonner'
import { itemAmounts } from '../lib/finance/budget'
import { uid } from '../lib/format'
import { fmtWon, isBlank, won } from '../lib/money'
import { checkText } from '../lib/validate'
import type { PlannerData, TripCandidate, WonOrBlank } from '../lib/types'
import { EntitySheet } from './EntitySheet'
import { MoneyInput, TextInput } from './form'

export const blankCandidate = (): TripCandidate => ({ id: '', name: '', notes: '', cost: '', pros: '' })
const TRIP_CAT = 'c-trip'

/** 예산의 신혼여행 대분류 금액(항목 합계) */
export const tripBudget = (d: Pick<PlannerData, 'budget'>) =>
  d.budget.items.filter((i) => i.categoryId === TRIP_CAT).reduce((s, i) => s + itemAmounts(i).effective, 0)

/**
 * 여행지 정하기: 그 후보의 예상 금액이 예산의 신혼여행 금액이 된다(대분류 예산 + 대표 항목 견적).
 * 취소하면 정할 때 넣은 견적을 비운다. 바뀌기 전·후 금액을 토스트로 알린다.
 */
export function chooseTrip(update: (fn: (d: PlannerData) => void) => void, data: PlannerData, cand: TripCandidate | null) {
  const before = tripBudget(data)
  const prevChosen = data.trip.chosenId
  const prevCost = data.trip.candidates.find((c) => c.id === prevChosen)?.cost ?? ''
  let after = before
  update((d) => {
    d.trip.chosenId = cand?.id ?? ''
    const main = d.budget.items.find((i) => i.categoryId === TRIP_CAT)
    const cat = d.budget.categories.find((c) => c.id === TRIP_CAT)
    if (cand && !isBlank(cand.cost)) {
      if (main) main.estimate = won(cand.cost)
      if (cat) cat.adjusted = won(cand.cost)
    } else if (!cand && main && !isBlank(prevCost) && won(main.estimate) === won(prevCost)) {
      main.estimate = ''
    }
    after = tripBudget(d)
  })
  const money = before !== after ? ` · 신혼여행 비용 ${fmtWon(before)} → ${fmtWon(after)}` : ''
  toast.success(cand ? `‘${cand.name}’(으)로 정했어요${money}` : `여행지 정하기를 취소했어요${money}`, {
    action: { label: '되돌리기', onClick: () => { const prev = data.trip.candidates.find((c) => c.id === prevChosen) ?? null; chooseTrip(update, { ...data, trip: { ...data.trip, chosenId: cand?.id ?? '' } }, prev) } },
    duration: 8000,
  })
}

/** 여행지 후보 추가·고치기 (이름 · 예상 금액 · 메모) */
export function CandidateSheet({ cand, onClose, update, isChosen }: {
  cand: TripCandidate; onClose: () => void; update: (fn: (d: PlannerData) => void) => void; isChosen: boolean
}) {
  return (
    <EntitySheet<TripCandidate> asDialog open onOpenChange={(o) => !o && onClose()} value={cand} startInEdit view={null}
      title={cand.id ? '후보 수정' : '여행지 후보 추가'}
      validate={(d) => [checkText(d.name, { required: true, max: 40, label: '여행지 이름' }).error].filter((x): x is string => !!x)}
      edit={(d, set, valid) => <>
        <TextInput label="여행지 이름" required max={40} placeholder="예: 발리, 하와이, 스위스" value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
        <MoneyInput label="예상 금액" value={d.cost as WonOrBlank} onChange={(v) => set((x) => ({ ...x, cost: v }))} onValidity={valid('cost')} />
        <TextInput label="메모" max={200} placeholder="예: 직항, 9월 날씨 좋음" value={d.notes} onChange={(v) => set((x) => ({ ...x, notes: v }))} />
      </>}
      onSave={(d) => {
        const clean = { ...d, name: checkText(d.name, { max: 40 }).value, notes: d.notes.trim() }
        update((x) => { const i = x.trip.candidates.findIndex((c) => c.id === d.id); if (i >= 0) x.trip.candidates[i] = clean; else x.trip.candidates.push({ ...clean, id: uid('tc') }) })
        toast.success('저장했어요')
      }}
      onDelete={cand.id ? () => { update((x) => { x.trip.candidates = x.trip.candidates.filter((c) => c.id !== cand.id); if (x.trip.chosenId === cand.id) x.trip.chosenId = '' }); toast.success('후보를 삭제했어요') } : undefined}
      deleteConfirm={isChosen ? `‘${cand.name}’은(는) 정한 여행지예요. 삭제하면 정하기도 취소돼요.` : `‘${cand.name}’ 후보를 삭제해요.`} />
  )
}
