import { ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { AddPlanSheet } from '../components/AddPlanSheet'
import { EntitySheet } from '../components/EntitySheet'
import { TextInput } from '../components/form'
import { ItemSheetById, PaidButton, UndatedPaymentRow } from '../components/ItemSheet'
import { TaskSheet } from '../components/TaskSheet'
import { setPaymentPaid } from '../components/common'
import { formatKoDate } from '../lib/dates'
import { moneySummary, saveActual, saveState, saveTarget, total } from '../lib/finance/people'
import { pct } from '../lib/format'
import { fmtWon } from '../lib/money'
import { addMonths, daysBetween, monthOf, monthText, todayStr } from '../lib/months'
import { monthPlan, type MonthPlan } from '../lib/plan'
import type { Payment, Task } from '../lib/types'
import { MoreInfo, PAYER_LABEL, ShortageLine, SplitLine } from './Money'
import { toggleTask, type ViewProps } from './types'
import { AREA_LABEL, AREAS, areaSummary, areaTasks, itemArea, taskTag, type Area, type AreaSummary } from '../lib/areas'
import { isOverdueTask } from '../lib/tasks'

type Go = (v: 'wedding' | 'honeymoon' | 'home' | 'money') => void
const AREA_VIEW: Record<Area, 'wedding' | 'honeymoon' | 'home'> = { wedding: 'wedding', trip: 'honeymoon', home: 'home' }

/** 영역 카드: 할 일 진행 · 드는 돈 · 낸 돈 · 남은 돈 — 누르면 그 영역 화면 */
function AreaCard({ a, onClick }: { a: AreaSummary; onClick: () => void }) {
  const p = pct(a.done, a.total)
  return (
    <button type="button" data-area={a.area} onClick={onClick} className="group/a grid min-w-0 gap-2 rounded-xl border bg-card px-4 py-3 text-left transition-colors hover:border-primary/40">
      <span className="flex items-center justify-between gap-2">
        <b className="text-[17px] group-hover/a:text-primary">{AREA_LABEL[a.area]}</b>
        <span className="text-[13px] font-semibold text-primary opacity-80 group-hover/a:opacity-100">준비하기 ›</span>
      </span>
      <span className="grid gap-1">
        <span className="flex items-baseline justify-between gap-2 text-sm"><span className="text-muted-foreground">할 일·체크리스트</span><span><b className="num">{a.done}/{a.total}</b> <span className="text-muted-foreground">완료</span>{a.overdue > 0 && <span className="ml-1.5 font-semibold text-warning">밀린 일 <span className="num">{a.overdue}</span></span>}</span></span>
        <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden><span className="block h-full rounded-full bg-primary" style={{ width: `${p}%` }} /></span>
      </span>
      <span className="grid gap-0.5 border-t pt-2 text-sm">
        <span className="flex justify-between gap-2"><span className="text-muted-foreground">드는 돈</span><b className="num">{fmtWon(a.need)}</b></span>
        <span className="flex justify-between gap-2"><span className="text-muted-foreground">낸 돈</span><span className="num">{fmtWon(a.paid)}</span></span>
        <span className="flex justify-between gap-2"><span className="text-muted-foreground">남은 돈</span><span className="num">{fmtWon(a.left)}</span></span>
      </span>
    </button>
  )
}

/** 대시보드: D-day → 총 필요한 돈 · 모은 돈 · 더 모을 돈(자금 밀린 일 한 줄) → 영역 카드 3개 → 이번 달·다음 달 */
export function Overview({ data, update, toast, goView }: ViewProps & { goView: Go }) {
  const [openTask, setOpenTask] = useState<Task | null>(null)
  const [decide, setDecide] = useState<Task | null>(null)
  const [addFor, setAddFor] = useState<string | null>(null)
  const [payFor, setPayFor] = useState<{ id: string; start: { preset?: Partial<Payment>; paymentId?: string } } | null>(null)
  const today = todayStr()
  const tm = monthOf(today)
  const f = data.finance
  const s = moneySummary(data, today)
  const areas = AREAS.map((k) => areaSummary(data, k, today))
  const allDone = areas.reduce((t, a) => t + a.done, 0), allTotal = areas.reduce((t, a) => t + a.total, 0)
  const p = pct(allDone, allTotal)
  const dday = f.weddingDate ? daysBetween(today, f.weddingDate) : 0
  // 자금 할 일은 돈 자세히 화면에 있고, 대시보드에는 밀린 것만 한 줄
  const moneyOverdue = areaTasks(data.tasks, null).filter((t) => isOverdueTask(t, tm)).length
  const plans = [monthPlan(data, tm, today), monthPlan(data, addMonths(tm, 1), today)]
  const planThisMonth = (['groom', 'bride'] as const).some((pid) => saveTarget(f, pid, tm) > 0)
  const saveLine = (['groom', 'bride'] as const).map((pid) => {
    const st = saveState(saveTarget(f, pid, tm), saveActual(f, pid, tm), tm, tm)
    return `${pid === 'groom' ? '신랑' : '신부'} ${st === 'done' ? '✓' : st === 'partial' ? '덜 모음' : '아직'}`
  }).join(' · ')

  return (
    <>
      {/* D-day 한 줄 */}
      <p className="-mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <b className="num font-serif text-[2rem] leading-none tracking-tight text-primary" aria-label={`결혼식까지 ${dday}일`}>{dday > 0 ? `D-${dday}` : dday === 0 ? 'D-Day' : `D+${-dday}`}</b>
        <span className="text-[15px] text-muted-foreground">{formatKoDate(f.weddingDate)} · 문학의집 · 준비 {p}%</span>
      </p>

      {/* 돈 세 개: 총 필요한 돈 · 모은 돈 · 더 모을 돈 */}
      <Card className="gap-0 p-0">
        <div className="grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="grid content-start gap-0.5 px-4 py-3 sm:px-5">
            <span className="text-[15px] font-semibold text-muted-foreground">총 필요한 돈</span>
            <b className="num text-xl leading-snug font-bold sm:text-[1.375rem]">{fmtWon(s.need)}</b>
            {s.houseNeed > 0 && <span className="text-[13px] text-muted-foreground"><span className="whitespace-nowrap">결혼 비용 <span className="num">{fmtWon(s.need - s.houseNeed)}</span></span> + <span className="whitespace-nowrap">신혼집 보증금 <span className="num">{fmtWon(s.houseNeed)}</span></span></span>}
          </div>
          <button type="button" data-money-detail="" onClick={() => goView('money')} className="group/m grid content-start gap-0.5 px-4 py-3 text-left transition-colors hover:bg-muted/40 sm:px-5">
            <span className="flex items-center justify-between gap-1 text-[15px] font-semibold text-muted-foreground">모은 돈<span className="text-[13px] font-semibold text-primary opacity-80 group-hover/m:opacity-100">돈 자세히 ›</span></span>
            <b className="num text-xl leading-snug font-bold sm:text-[1.375rem]">{fmtWon(total(s.collected))}</b>
            <SplitLine v={s.collected} />
            {s.houseCollected > 0 && <span className="text-[13px] text-muted-foreground">신혼집 보증금 <span className="num">{fmtWon(s.houseCollected)}</span> 포함</span>}
          </button>
          <div className="grid content-start gap-0.5 px-4 py-3 sm:px-5">
            <span className="flex items-center gap-1 text-[15px] font-semibold text-muted-foreground">더 모을 돈<MoreInfo s={s} /></span>
            <b className="num text-xl leading-snug font-bold text-primary sm:text-[1.375rem]">{fmtWon(s.moreTotal)}</b>
            {s.monthsLeft > 0 && s.moreTotal > 0
              ? <span className="text-[13px] text-muted-foreground">한 달에 <span className="whitespace-nowrap">신랑 <b className="num text-foreground">{fmtWon(s.monthly.groom)}</b></span> · <span className="whitespace-nowrap">신부 <b className="num text-foreground">{fmtWon(s.monthly.bride)}</b></span> <span className="whitespace-nowrap">({s.monthsLeft}달)</span></span>
              : <SplitLine v={s.more} />}
          </div>
        </div>
        {(planThisMonth || s.shortage || moneyOverdue > 0) && (
          <div className="grid gap-1 border-t px-4 py-2 sm:px-5">
            {planThisMonth && (
              <button type="button" onClick={() => goView('money')} className="flex min-h-10 items-center justify-between gap-2 text-left text-sm text-muted-foreground hover:text-primary">
                <span>{monthText(tm)} 저축 {saveLine}</span><span className="font-semibold text-primary">기록하기 ›</span>
              </button>
            )}
            {moneyOverdue > 0 && (
              <button type="button" data-money-overdue="" onClick={() => goView('money')} className="flex min-h-10 items-center justify-between gap-2 text-left text-sm font-semibold text-warning hover:text-primary">
                <span>자금 밀린 일 <span className="num">{moneyOverdue}</span></span><span className="text-primary">돈 자세히 ›</span>
              </button>
            )}
            <ShortageLine s={s} />
          </div>
        )}
      </Card>

      {/* 영역 카드 3개 (드는 돈 합 = 총 필요한 돈) */}
      <div className="grid gap-3 md:grid-cols-3">
        {areas.map((a) => <AreaCard key={a.area} a={a} onClick={() => goView(AREA_VIEW[a.area])} />)}
      </div>

      {/* 이번 달 · 다음 달: 세 영역의 정할 일 · 할 일 · 쓸 돈 (줄마다 영역 꼬리표) */}
      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-6">
        {plans.map((pl, i) => (
          <PlanCard key={pl.month} plan={pl} title={i === 0 ? '이번 달' : '다음 달'} today={today}
            onAdd={() => setAddFor(pl.month)}
            onPay={(itemId, paymentId) => setPayFor({ id: itemId, start: { paymentId } })}
            onAddDate={(itemId, amount) => setPayFor({ id: itemId, start: { preset: { kind: '잔금', amount } } })}
            onPaid={(itemId, payment, name) => setPaymentPaid(update, itemId, payment.id, !payment.paid, name, today)}
            onToggle={(t, dn) => toggleTask(update, t.id, dn)} onOpenTask={setOpenTask} onDecide={setDecide}
            goView={goView} />
        ))}
      </div>


      {addFor && <AddPlanSheet data={data} month={addFor} open onOpenChange={(o) => !o && setAddFor(null)} update={update} toast={toast} />}
      {decide && (
        <EntitySheet<{ decision: string }> asDialog open onOpenChange={(o) => !o && setDecide(null)} value={{ decision: decide.decision ?? '' }} startInEdit view={null}
          title="정했어요" description={decide.name}
          edit={(d, set) => <TextInput label="정한 내용 (한 줄)" max={100} placeholder="예: A 스튜디오로" value={d.decision} onChange={(v) => set(() => ({ decision: v }))} />}
          onSave={(d) => { update((x) => { const t = x.tasks.find((k) => k.id === decide.id); if (t) { t.status = '완료'; t.decision = d.decision.trim() } }); toast(`‘${decide.name}’ 정했어요`) }} />
      )}
      {openTask && <TaskSheet task={openTask} open onOpenChange={(o) => !o && setOpenTask(null)} update={update} />}
      {payFor && <ItemSheetById data={data} update={update} toast={toast} id={payFor.id} onClose={() => setPayFor(null)} startPayment={payFor.start} />}
    </>
  )
}

/** 줄 끝 작은 회색 영역 꼬리표 */
const Tag = ({ children }: { children: React.ReactNode }) => <span className="shrink-0 text-[13px] font-normal text-muted-foreground">{children}</span>

/** 이번 달 / 다음 달 묶음 */
function PlanCard({ plan, title, today, onAdd, onPay, onAddDate, onPaid, onToggle, onOpenTask, onDecide, goView }: {
  plan: MonthPlan; title: string; today: string; onAdd: () => void
  onPay: (itemId: string, paymentId: string) => void; onAddDate: (itemId: string, amount: number) => void
  onPaid: (itemId: string, payment: Payment, name: string) => void
  onToggle: (t: Task, done: boolean) => void; onOpenTask: (t: Task) => void; onDecide: (t: Task) => void
  goView: Go
}) {
  const empty = !plan.spend.length && !plan.decide.length && !plan.todo.length
  const sub = (label: string, n: number) => <h4 className="mt-2 text-sm font-bold text-muted-foreground">{label} <span className="num font-normal">{n}</span></h4>
  return (
    <Card className="gap-1 p-4 sm:px-5 sm:py-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[17px] font-bold">{title} <span className="text-[15px] font-semibold text-muted-foreground">{monthText(plan.month)}</span></h3>
        <Button variant="outline" size="sm" onClick={onAdd}><Plus className="size-4" />추가</Button>
      </div>
      {empty && <p className="py-3 text-[15px] text-muted-foreground">등록된 게 없어요. ‘추가’로 쓸 돈·정할 일·할 일을 적어 두세요.</p>}

      {plan.spend.length > 0 && <>{sub('쓸 돈', plan.spend.length)}
        <ul className="divide-y">
          {plan.spend.map((e) => e.type === 'undated'
            ? <UndatedPaymentRow key={`u-${e.item.id}`} name={e.item.name} kind={`${e.kind} · ${AREA_LABEL[itemArea(e.item)]}`} amount={e.amount} onAddDate={() => (e.item.linked ? goView('home') : onAddDate(e.item.id, e.amount))} />
            : (
              <li key={e.payment.id} className="flex min-h-12 items-center gap-2 py-1">
                <button type="button" onClick={() => onPay(e.item.id, e.payment.id)} className="group/pay flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
                  <span className={cn('num w-14 shrink-0 text-sm', e.overdue ? 'font-semibold text-destructive' : 'text-muted-foreground')}>{formatKoDate(e.payment.dueDate, { year: false, weekday: false })}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium group-hover/pay:text-primary">{e.item.name} <span className="text-muted-foreground">{e.payment.kind}</span></span>
                    <span className="block text-[13px] text-muted-foreground">{e.overdue ? '기한 지남 · ' : ''}{PAYER_LABEL[e.payment.paidBy ?? 'both']} · {AREA_LABEL[itemArea(e.item)]}</span>
                  </span>
                  <b className="num shrink-0 text-[15px]">{fmtWon(e.payment.amount)}</b>
                </button>
                <PaidButton paid={e.payment.paid} onToggle={() => onPaid(e.item.id, e.payment, `${e.item.name} ${e.payment.kind}`)} />
              </li>
            ))}
        </ul>
      </>}

      {plan.decide.length > 0 && <>{sub('정할 일', plan.decide.length)}
        <ul className="divide-y">
          {plan.decide.map((e) => e.type === 'trip' ? (
            <li key="trip" className="flex min-h-12 items-center gap-2 py-1">
              <button type="button" onClick={() => goView('honeymoon')} className="min-h-11 min-w-0 flex-1 text-left text-[15px] font-medium hover:text-primary">
                신혼여행지 정하기 <span className={cn('num text-[13px]', e.due < today ? 'font-semibold text-destructive' : 'text-muted-foreground')}>(마감 {formatKoDate(e.due, { year: false, weekday: false })})</span> <Tag>신혼여행</Tag>
              </button>
              <Button variant="outline" size="sm" className="shrink-0" onClick={() => goView('honeymoon')}>정하러 가기</Button>
            </li>
          ) : (
            <li key={e.task.id} className="flex min-h-12 items-center gap-2 py-1">
              <button type="button" onClick={() => onOpenTask(e.task)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left text-[15px] font-medium hover:text-primary"><Urgent task={e.task} /><span className="min-w-0">{e.task.name} <Tag>{taskTag(e.task)}</Tag></span></button>
              <Button variant="outline" size="sm" className="shrink-0" onClick={() => onDecide(e.task)}>정했어요</Button>
            </li>
          ))}
        </ul>
      </>}

      {plan.todo.length > 0 && <>{sub('할 일', plan.todo.length)}
        <ul className="divide-y">
          {plan.todo.map((e) => e.type === 'homeDates' ? (
            <li key="homeDates" className="flex min-h-12 items-center gap-2 py-1">
              <button type="button" onClick={() => goView('home')} className="min-h-11 min-w-0 flex-1 text-left text-[15px] font-medium hover:text-primary">신혼집 계약금·잔금 날짜 넣기 <Tag>신혼집</Tag></button>
              <span className="shrink-0 text-sm font-semibold text-primary">입력 ›</span>
            </li>
          ) : e.type === 'loan' ? (
            <li key="loan" className="flex min-h-12 items-center gap-2 py-1">
              <button type="button" onClick={() => goView('home')} className="min-h-11 min-w-0 flex-1 text-left text-[15px] font-medium hover:text-primary">
                전세대출 승인 받기 <span className="num text-[13px] text-muted-foreground">(잔금 {formatKoDate(e.balanceDate, { year: false, weekday: false })})</span> <Tag>신혼집</Tag>
              </button>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </li>
          ) : <CompactTask key={e.task.id} task={e.task} today={today} onToggle={(dn) => onToggle(e.task, dn)} onOpen={() => onOpenTask(e.task)} />)}
        </ul>
      </>}

    </Card>
  )
}

/** 최우선이면 제목 앞 빨간 점 (체크리스트 규칙과 같음) */
const Urgent = ({ task }: { task: Task }) => task.priority === '최우선' ? <span className="size-2 shrink-0 rounded-full bg-destructive" role="img" aria-label="최우선" /> : null

/** 대시보드용 한 줄 할 일: 체크 · (최우선 빨간 점) 제목 · 영역 꼬리표 (좁으면 꼬리표만 제목 아래로) */
function CompactTask({ task: x, today, onToggle, onOpen }: { task: Task; today: string; onToggle: (done: boolean) => void; onOpen: () => void }) {
  const done = x.status === '완료'
  return (
    <li className="flex min-h-12 items-center py-1">
      <label className="-ml-2 grid size-11 shrink-0 cursor-pointer place-items-center">
        <Checkbox checked={done} onCheckedChange={(c) => onToggle(!!c)} aria-label={`${x.name} 완료`} className="size-5" />
      </label>
      <button type="button" onClick={onOpen} className="@container flex min-h-11 min-w-0 flex-1 items-center text-left hover:text-primary">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 @[22rem]:flex-row @[22rem]:items-center @[22rem]:gap-2">
          <span className={cn('flex min-w-0 flex-1 items-center gap-2 text-[15px] font-medium', done && 'text-muted-foreground line-through')}><Urgent task={x} /><span className="line-clamp-2 min-w-0">{x.name}</span></span>
          <span className="flex shrink-0 items-center gap-1.5 text-[13px] text-muted-foreground">
            {x.month < monthOf(today) && <span className="font-semibold text-destructive">{monthText(x.month)}에 못 한 일</span>}
            {x.due && <span className={cn('num', x.due < today && 'font-semibold text-destructive')}>{formatKoDate(x.due, { year: false, weekday: false })}</span>}
            <span>{taskTag(x)}</span>
          </span>
        </span>
      </button>
    </li>
  )
}
