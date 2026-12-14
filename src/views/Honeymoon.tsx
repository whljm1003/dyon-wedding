import { CheckCircle2, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { Checklist } from '../components/Checklist'
import { DateInput } from '../components/form'
import { Pill } from '../components/status'
import { blankCandidate, CandidateSheet, chooseTrip, tripBudget } from '../components/TripSheets'
import { formatKoDate } from '../lib/dates'
import { uid } from '../lib/format'
import { fmtWon, isBlank } from '../lib/money'
import { daysBetween, todayStr } from '../lib/months'
import { chosenCandidate, tripDateIssues, tripNights } from '../lib/trip'
import type { TripCandidate } from '../lib/types'
import { AreaMoney, AreaTasks } from '../components/AreaSections'
import type { ViewProps } from './types'

/** 신혼여행 준비: 할 일 → 드는 돈 → 여행지 후보 → 언제까지 정할지 → 출발일 → 준비할 것 */
export function Honeymoon({ data, update, toast }: ViewProps) {
  const [cand, setCand] = useState<TripCandidate | null>(null)
  const t = data.trip
  const chosen = chosenCandidate(t)
  const today = todayStr()
  const budget = tripBudget(data)
  const iss = tripDateIssues(t, data.finance.weddingDate)
  const nights = tripNights(t.departDate, t.returnDate)
  const done = data.tripTasks.filter((x) => x.done).length
  const left = t.decideBy ? daysBetween(today, t.decideBy) : null
  const setTrip = (fn: (x: typeof t) => void) => update((d) => fn(d.trip))

  return (
    <>
      <AreaTasks data={data} update={update} toast={toast} area="trip" />
      <AreaMoney data={data} update={update} toast={toast} area="trip" />

      {/* 여행지 후보 */}
      <Card className="gap-2 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold">여행지 후보</h3>
          <Button variant="outline" size="sm" onClick={() => setCand(blankCandidate())}><Plus className="size-4" />후보 추가</Button>
        </div>
        <p className="text-sm text-muted-foreground">신혼여행 예산 <b className="num text-foreground">{fmtWon(budget)}</b> · 후보를 정하면 그 예상 금액이 예산이 돼요.</p>
        {t.candidates.length === 0 ? <p className="rounded-md bg-muted/60 p-4 text-center text-[15px] text-muted-foreground">아직 후보가 없어요. 가고 싶은 곳과 예상 금액을 추가해 비교해 보세요.</p> : (
          <ul className="divide-y">
            {t.candidates.map((c) => {
              const on = c.id === t.chosenId
              return (
                <li key={c.id} className={cn('flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-2', on && 'rounded-md bg-success-soft/50 px-2')}>
                  <button type="button" onClick={() => setCand(c)} className="group/c min-w-0 flex-1 text-left">
                    <span className="flex flex-wrap items-center gap-2"><span className="text-[16px] font-semibold group-hover/c:text-primary">{c.name}</span>{on && <Pill tone="success" icon={CheckCircle2}>정했어요</Pill>}</span>
                    <span className="block text-[13px] text-muted-foreground">{isBlank(c.cost) ? '예상 금액 미정' : <>예상 <span className="num">{fmtWon(c.cost)}</span></>}{c.notes && ` · ${c.notes}`}</span>
                  </button>
                  {on
                    ? <Button variant="ghost" size="sm" onClick={() => chooseTrip(update, data, null)}>취소</Button>
                    : <Button variant="outline" size="sm" onClick={() => chooseTrip(update, data, c)}>이걸로 정하기</Button>}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {/* 2. 언제까지 정해야 하나 */}
      <Card className="gap-2 p-4 sm:p-5">
        <h3 className="text-lg font-bold">언제까지 정해야 하나</h3>
        <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,18rem)_1fr]">
          <DateInput label="여행지 정할 마감일" value={t.decideBy ?? ''} onChange={(v) => setTrip((x) => { x.decideBy = v })} />
          <p className="pb-2 text-[15px]">
            {chosen ? <span className="font-semibold text-success">정했어요 · {chosen.name}</span>
              : left === null ? <span className="text-muted-foreground">마감일을 넣으면 그 달 대시보드 ‘정할 일’에 나와요.</span>
              : left < 0 ? <span className="font-semibold text-destructive">마감이 {-left}일 지났어요</span>
              : <span className="text-muted-foreground">마감까지 <b className="num text-foreground">{left}일</b> · 대시보드 ‘정할 일’에 나와요</span>}
          </p>
        </div>
      </Card>

      {/* 3. 출발일 */}
      <Card className="gap-2 p-4 sm:p-5">
        <h3 className="text-lg font-bold">출발일</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <DateInput label="출발일" value={t.departDate} onChange={(v) => setTrip((x) => { x.departDate = v })} warning={iss.departDate?.warning} />
          <div>
            <DateInput label="돌아오는 날" value={t.returnDate} onChange={(v) => setTrip((x) => { x.returnDate = v })} />
            {iss.returnDate && <p role="alert" className="mt-2 text-sm font-medium text-destructive">{iss.returnDate.error}</p>}
          </div>
        </div>
        <p className="text-[15px] text-muted-foreground">{nights !== null ? <b className="text-foreground">{nights}박 {nights + 1}일</b> : t.departDate ? '돌아오는 날을 넣어 주세요' : '아직 미정이어도 괜찮아요'}{t.departDate && ` · ${formatKoDate(t.departDate, { year: false })} 출발`}</p>
      </Card>

      {/* 4. 준비할 것 */}
      <Card className="gap-1 p-4 sm:p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-lg font-bold">준비할 것</h3>
          <span className="num text-sm text-muted-foreground">{done} / {data.tripTasks.length}</span>
        </div>
        <Checklist items={data.tripTasks} withNotes addLabel="준비할 것 추가"
          onToggle={(id, v) => update((d) => { const x = d.tripTasks.find((k) => k.id === id); if (x) x.done = v })}
          onSave={(r) => update((d) => { const x = d.tripTasks.find((k) => k.id === r.id); if (x) { x.name = r.name; x.notes = r.notes ?? '' } })}
          onDelete={(id) => update((d) => { d.tripTasks = d.tripTasks.filter((k) => k.id !== id) })}
          onAdd={(name) => update((d) => { d.tripTasks.push({ id: uid('trip'), name, notes: '', done: false }) })} />
      </Card>

      {cand && <CandidateSheet cand={cand} isChosen={cand.id === t.chosenId} onClose={() => setCand(null)} update={update} />}
    </>
  )
}
