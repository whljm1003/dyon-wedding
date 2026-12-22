import { CheckCircle2, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { AreaCost, OpenRow, SectionHead, TaskList } from '../components/AreaSections'
import { PanelSheet } from '../components/EntitySheet'
import { DateInput } from '../components/form'
import { Pill } from '../components/status'
import { blankCandidate, CandidateSheet, chooseTrip, tripBudget } from '../components/TripSheets'
import { formatKoDate } from '../lib/dates'
import { fmtWon, isBlank } from '../lib/money'
import { daysBetween, todayStr } from '../lib/months'
import { chosenCandidate, tripDateIssues, tripNights } from '../lib/trip'
import type { TripCandidate } from '../lib/types'
import type { ViewProps } from './types'

/** 신혼여행 준비: 탭 할 일 | 비용 | 여행 계획(여행지·정할 마감일·출발일) */
export function Honeymoon({ data, update, toast, tab, setTab }: ViewProps & { tab: string; setTab: (t: string) => void }) {
  const [cand, setCand] = useState<TripCandidate | null>(null)
  const [cands, setCands] = useState(false)
  const t = data.trip
  const chosen = chosenCandidate(t)
  const today = todayStr()
  const budget = tripBudget(data)
  const iss = tripDateIssues(t, data.finance.weddingDate)
  const nights = tripNights(t.departDate, t.returnDate)
  const left = t.decideBy ? daysBetween(today, t.decideBy) : null
  const setTrip = (fn: (x: typeof t) => void) => update((d) => fn(d.trip))

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList aria-label="신혼여행 준비">
        <TabsTrigger value="todo">할 일</TabsTrigger>
        <TabsTrigger value="cost">비용</TabsTrigger>
        <TabsTrigger value="plan">여행 계획</TabsTrigger>
      </TabsList>

      <TabsContent value="todo">
        <TaskList data={data} update={update} toast={toast} area="trip" />
      </TabsContent>

      <TabsContent value="cost">
        <AreaCost data={data} update={update} toast={toast} area="trip" />
      </TabsContent>

      <TabsContent value="plan">
        <Card className="gap-1 p-4 sm:px-5">
          <SectionHead title="여행 계획" />
          <div className="divide-y">
            <OpenRow data-trip-candidates="" title={<>여행지 <span className={cn('ml-1 font-semibold', chosen ? 'text-success' : 'text-warning')}>{chosen ? chosen.name : '미정'}</span></>}
              value={`후보 ${t.candidates.length}개`} onClick={() => setCands(true)} />
            <div className="grid gap-1 py-3">
              <DateInput label="정할 마감일" value={t.decideBy ?? ''} onChange={(v) => setTrip((x) => { x.decideBy = v })} />
              {!chosen && left !== null && <p className={cn('text-sm', left < 0 ? 'font-semibold text-warning' : 'text-muted-foreground')}>{left < 0 ? `마감이 ${-left}일 지났어요` : `마감까지 ${left}일`}</p>}
            </div>
            <div className="grid gap-3 py-3 sm:grid-cols-2">
              <DateInput label="출발일" value={t.departDate} onChange={(v) => setTrip((x) => { x.departDate = v })} warning={iss.departDate?.warning} />
              <div>
                <DateInput label="돌아오는 날" value={t.returnDate} onChange={(v) => setTrip((x) => { x.returnDate = v })} />
                {iss.returnDate && <p role="alert" className="mt-2 text-sm font-medium text-destructive">{iss.returnDate.error}</p>}
              </div>
              {nights !== null && <p className="text-[15px] font-semibold sm:col-span-2">{nights}박 {nights + 1}일{t.departDate && <span className="font-normal text-muted-foreground"> · {formatKoDate(t.departDate, { year: false })} 출발</span>}</p>}
            </div>
          </div>
        </Card>
      </TabsContent>

      {/* 여행지 후보: 목록·추가·정하기(정하면 그 예상 금액이 신혼여행 비용) */}
      <PanelSheet open={cands} onOpenChange={setCands} title="여행지 후보" description={`신혼여행 비용 ${fmtWon(budget)} · 정하면 그 예상 금액으로 바뀌어요`}>
        <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setCand(blankCandidate())}><Plus className="size-4" />후보 추가</Button>
        {t.candidates.length === 0 ? <p className="text-[15px] text-muted-foreground">아직 후보가 없어요.</p> : (
          <ul className="divide-y">
            {t.candidates.map((c) => {
              const on = c.id === t.chosenId
              return (
                <li key={c.id} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <button type="button" onClick={() => setCand(c)} className="group/c min-w-0 flex-1 text-left">
                    <span className="flex flex-wrap items-center gap-2"><span className="text-[15px] font-semibold group-hover/c:text-primary">{c.name}</span>{on && <Pill tone="success" icon={CheckCircle2}>정했어요</Pill>}</span>
                    {(!isBlank(c.cost) || c.notes) && <span className="block text-[13px] text-muted-foreground">{!isBlank(c.cost) && <>예상 <span className="num">{fmtWon(c.cost)}</span></>}{!isBlank(c.cost) && c.notes && ' · '}<span className="whitespace-pre-line [overflow-wrap:anywhere]">{c.notes}</span></span>}
                  </button>
                  {on
                    ? <Button variant="ghost" size="sm" onClick={() => chooseTrip(update, data, null)}>취소</Button>
                    : <Button variant="outline" size="sm" onClick={() => chooseTrip(update, data, c)}>이걸로 정하기</Button>}
                </li>
              )
            })}
          </ul>
        )}
      </PanelSheet>
      {cand && <CandidateSheet cand={cand} isChosen={cand.id === t.chosenId} onClose={() => setCand(null)} update={update} />}
    </Tabs>
  )
}
