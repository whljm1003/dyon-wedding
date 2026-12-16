import { AlertTriangle, Check, CircleDashed, Minus, Pencil, X } from 'lucide-react'
import { Fragment, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { EmptyState, InfoTip } from '../components/common'
import { EntitySheet, ListRow } from '../components/EntitySheet'
import { DateInput, IntInput, MoneyInput, MonthSelect } from '../components/form'
import { ItemSheetById } from '../components/ItemSheet'
import { Pill } from '../components/status'
import { formatKoDate } from '../lib/dates'
import { BudgetReview } from './BudgetReview'
import { expenseBudget } from '../lib/finance/budget'
import { listPayments } from '../lib/finance/payments'
import { moneySummary, saveActual, saveState, saveTarget, savingTableMonths, total, type SaveState, type Split } from '../lib/finance/people'
import { fmtWon, isBlank, won } from '../lib/money'
import { monthLabeler, monthOf, monthSpan, monthText, todayStr } from '../lib/months'
import { RANGES } from '../lib/validate'
import type { FinanceData, Payer, WonOrBlank } from '../lib/types'
import { TaskList } from '../components/AreaSections'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AREAS, AREA_LABEL, areaSummary } from '../lib/areas'
import type { ViewProps } from './types'

export const PAYER_LABEL: Record<Payer, string> = { groom: '신랑', bride: '신부', both: '같이' }
const PEOPLE = [['groom', '신랑'], ['bride', '신부']] as const

/** 신랑·신부 몫 작은 줄 */
export function SplitLine({ v, className }: { v: Split; className?: string }) {
  return <span className={cn('text-[13px] text-muted-foreground', className)}>신랑 <span className="num">{fmtWon(v.groom)}</span> · 신부 <span className="num">{fmtWon(v.bride)}</span></span>
}

/** 총 필요한 돈 아래 두 줄: "결혼식 X + 신혼여행 Y + 신혼집 Z원" / "(신혼집 보증금 N원 포함)" — 영역 카드와 같은 숫자 */
export function NeedBreakdown({ data, houseNeed, className }: { data: ViewProps['data']; houseNeed: number; className?: string }) {
  const today = todayStr()
  const parts = AREAS.map((a) => ({ a, v: areaSummary(data, a, today).need }))
  return (
    <span className={cn('block text-[13px] text-muted-foreground', className)}>
      <span className="block">{parts.map(({ a, v }, i) => <Fragment key={a}>{i > 0 && ' + '}<span className="whitespace-nowrap">{AREA_LABEL[a]} <span className="num">{fmtWon(v)}</span></span></Fragment>)}</span>
      {houseNeed > 0 && <span className="block">(신혼집 보증금 <span className="num">{fmtWon(houseNeed)}</span> 포함)</span>}
    </span>
  )
}

/** 더 모을 돈 ⓘ: 계산식과 각 값 */
export function MoreInfo({ s }: { s: ReturnType<typeof moneySummary> }) {
  return (
    <InfoTip className="-my-1" label="더 모을 돈 계산">
      <div className="grid gap-1.5">
        <p className="font-semibold">더 모을 돈 = 총 필요한 돈 − 모은 돈 − 축의금 예상</p>
        {([['총 필요한 돈', s.need], ['− 모은 돈', total(s.collected)], ['− 축의금 예상', s.gift]] as [string, number][]).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3"><span>{k}</span><b className="num">{fmtWon(v)}</b></div>
        ))}
        <div className="flex justify-between gap-3 border-t pt-1.5"><span>= 더 모을 돈</span><b className="num">{fmtWon(s.moreTotal)}</b></div>
        <p className="text-[13px] text-muted-foreground">
          {s.monthsLeft > 0 ? `${s.savings.rows.length ? '남은 저축 기간' : '결혼식 전'} ${s.monthsLeft}개월로 나눠 1,000원 단위로 올렸어요. 나누는 비율은 신랑 ${s.groomPct} : 신부 ${100 - s.groomPct}.` : '남은 저축 기간이 없어요.'}
        </p>
      </div>
    </InfoTip>
  )
}

export function ShortageLine({ s }: { s: ReturnType<typeof moneySummary> }) {
  if (!s.shortage) return null
  return (
    <p className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2.5 text-sm text-warning">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="grid gap-0.5 break-keep">
        <span className="flex flex-wrap items-baseline gap-x-2 font-semibold">
          <span>{monthText(s.shortage.month)} 축의금 수령 전</span>
          <span className="num">최대 {fmtWon(s.shortage.amount)} 부족 예상</span>
        </span>
        {s.flow.rows.some(r => r.outs.some(o => o.assumed)) && <span className="text-[13px] leading-5">결제일이 미정인 비용은 예식 월에 축의금보다 먼저 낸다고 가정했어요.</span>}
      </span>
    </p>
  )
}

const STATE: Record<SaveState, { label: string; icon: typeof Check; cls: string }> = {
  done: { label: '모았음', icon: Check, cls: 'text-success' },
  partial: { label: '덜 모음', icon: Minus, cls: 'text-warning' },
  none: { label: '안 모음', icon: X, cls: 'text-destructive' },
  progress: { label: '진행 중', icon: CircleDashed, cls: 'text-muted-foreground' },
  planned: { label: '예정', icon: CircleDashed, cls: 'text-muted-foreground/60' },
  off: { label: '계획 없음', icon: Minus, cls: 'text-muted-foreground/50' },
}
export const saveStateLabel = (st: SaveState) => STATE[st].label

interface SaveCell { month: string; personId: 'groom' | 'bride'; actual: WonOrBlank; target: number }

/** 자금: 얼마 가졌고 얼마 썼는지 — 지금 가진 돈 → 매달 저축 → 쓴 돈 내역 → 축의금 예상 */
export function Money({ data, update, toast, openFlow, tab = 'saving', setTab = () => undefined }: ViewProps & { openFlow: () => void; tab?: string; setTab?: (t: string) => void }) {
  const today = todayStr()
  const tm = monthOf(today)
  const f = data.finance
  const s = moneySummary(data, today)
  const [editCash, setEditCash] = useState(false)
  const [editPlan, setEditPlan] = useState(false)
  const [editGift, setEditGift] = useState(false)
  const [cell, setCell] = useState<SaveCell | null>(null)
  const [openItem, setOpenItem] = useState<string | null>(null)
  const setF = (fn: (x: FinanceData) => void) => update((d) => fn(d.finance))
  const rate = s.need ? Math.min(100, Math.round((total(s.collected) / s.need) * 100)) : 0

  const months = savingTableMonths(f, tm)
  const label = monthLabeler(months)
  const paid = listPayments(expenseBudget(data.budget)).filter((x) => x.payment.paid).sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  const catName = (id: string) => data.budget.categories.find((c) => c.id === id)?.name ?? ''
  const actualSum = (pid: string) => months.reduce((t, m) => t + won(saveActual(f, pid, m) || 0), 0)
  const targetSum = (pid: string) => months.reduce((t, m) => t + saveTarget(f, pid, m), 0)
  const g = f.gift
  const plan = s.savings.rows
  const first = plan[0]
  const last = plan[plan.length - 1]
  const uniform = first && plan.every(row => row.people.every(p => p.target === first.people[0]?.target))

  return (
    <>
      {/* 머리: 진행 막대(모은 돈 / 총 필요한 돈) + 모은 돈 · 더 모을 돈 */}
      <Card className="gap-3 p-4 sm:p-5">
        <div className="grid gap-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-muted-foreground">
            <span><span className="whitespace-nowrap">모은 돈 <b className="num text-foreground">{fmtWon(total(s.collected))}</b></span> / <span className="whitespace-nowrap">총 필요한 돈 <b className="num text-foreground">{fmtWon(s.need)}</b></span></span>
            <b className="num text-primary">{rate}%</b>
          </div>
          <NeedBreakdown data={data} houseNeed={s.houseNeed} />
          <div className="h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="모은 돈 비율" aria-valuenow={rate} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-primary" style={{ width: `${rate}%` }} />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-0.5">
            <span className="text-[15px] font-semibold text-muted-foreground">모은 돈</span>
            <b className="num text-[1.6rem] leading-tight font-bold tracking-tight">{fmtWon(total(s.collected))}</b>
            <SplitLine v={s.collected} />
            {s.houseCollected > 0 && <span className="text-[13px] text-muted-foreground">신혼집 보증금 <span className="num">{fmtWon(s.houseCollected)}</span> 포함</span>}
          </div>
          <div className="grid gap-0.5">
            <span className="flex items-center gap-1 text-[15px] font-semibold text-muted-foreground">더 모을 돈<MoreInfo s={s} /></span>
            <b className="num text-[1.6rem] leading-tight font-bold tracking-tight text-primary">{fmtWon(s.moreTotal)}</b>
            {s.monthsLeft > 0 && s.moreTotal > 0
              ? <span className="text-[13px] text-muted-foreground">월 필요액 · <span className="num">신랑 약 {fmtWon(s.monthly.groom)}</span> · <span className="num">신부 약 {fmtWon(s.monthly.bride)}</span> ({s.monthsLeft}개월)</span>
              : <SplitLine v={s.more} />}
          </div>
        </div>
        <ShortageLine s={s} />
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="자금 현황">
          <TabsTrigger value="saving">저축</TabsTrigger>
          <TabsTrigger value="budget">예산</TabsTrigger>
          <TabsTrigger value="spent">쓴 돈</TabsTrigger>
          <TabsTrigger value="todo">자금 할 일</TabsTrigger>
        </TabsList>
        <TabsContent value="budget">
          <BudgetReview data={data} update={update} toast={toast} s={s} openFlow={openFlow} />
        </TabsContent>
        <TabsContent value="saving">
      {/* 1. 지금 가진 돈 */}
      <Card className="gap-2 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1 text-[17px] font-bold">지금 가진 돈 <InfoTip label="가진 돈 설명">{s.startCash.byPerson
            ? <>처음 가진 돈 신랑 {fmtWon(s.startCash.groom)} · 신부 {fmtWon(s.startCash.bride)}에 저축을 더하고 낸 돈을 뺐어요.</>
            : <>처음 가진 돈 {fmtWon(f.startCash)}을 반반으로 보고 있어요. ‘처음 가진 돈 수정’에서 신랑·신부로 나눠 넣어 주세요.</>}</InfoTip></h3>
          <Button variant="ghost" size="sm" className="px-2 text-primary" onClick={() => setEditCash(true)}><Pencil className="size-4" />처음 가진 돈 수정</Button>
        </div>
        <div className="divide-y">
          {PEOPLE.map(([id, name]) => (
            <div key={id} className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 py-2">
              <span className="font-semibold">{name}</span>
              <span className="grid justify-items-end">
                <b className="num text-[16px]">{fmtWon(s.cash[id] + s.homeCash[id])}</b>
                {s.homeCash[id] > 0 && <span className="flex flex-wrap items-center justify-end gap-1 text-[13px] text-muted-foreground">일반 <span className="num">{fmtWon(s.cash[id])}</span> + <Pill tone="info">신혼집용</Pill><span className="num">{fmtWon(s.homeCash[id])}</span></span>}
              </span>
            </div>
          ))}
          <div className="flex min-h-11 items-center justify-between gap-3 py-2 text-[15px]">
            <span className="text-muted-foreground">합계</span><b className="num">{fmtWon(total(s.cash) + total(s.homeCash))}</b>
          </div>
        </div>

      </Card>

      {/* 2. 매달 저축: 달 × 신랑·신부, 칸을 눌러 실제 넣은 돈 기록 */}
      <Card className="gap-2 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[17px] font-bold">매달 저축</h3>
          <Button variant="ghost" size="sm" className="px-2 text-primary" onClick={() => setEditPlan(true)}><Pencil className="size-4" />저축 계획 수정</Button>
        </div>
        {first && last && (
          <div className="grid gap-1 rounded-md bg-muted/50 px-3 py-2.5 text-sm break-keep">
            <p className="flex flex-wrap items-baseline gap-x-2 font-semibold">
              <span>{monthSpan(first.month, last.month)} 저축 목표</span>
              <span className="num">{fmtWon(s.savings.plannedTotal)}</span>
              {uniform && first.people.length > 0 && <span className="text-muted-foreground font-normal">각자 월 {fmtWon(first.people[0].target)}씩 {plan.length}개월</span>}
            </p>
            <p className="text-muted-foreground">계획대로 저축하고 예상 축의금을 받으면{' '}
              {s.flow.finalShortfall > 0
                ? <><b className="num text-foreground">총 {fmtWon(s.flow.finalShortfall)}</b>이 부족해요.</>
                : '예상 비용을 모두 충당할 수 있어요.'}
            </p>
          </div>
        )}
        {months.length === 0 ? <EmptyState title="저축 계획이 없어요">‘저축 계획 수정’에서 시작 달과 기간을 넣어 주세요.</EmptyState> : (
          <table className="w-full table-fixed text-[14px]">
            <thead>
              <tr className="border-b text-left text-[13px] text-muted-foreground">
                <th className="w-[5.5rem] py-2 font-semibold sm:w-32">달</th>
                <th className="py-2 font-semibold">신랑</th>
                <th className="py-2 font-semibold">신부</th>
                <th className="hidden py-2 text-right font-semibold sm:table-cell">합계</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {months.filter((m) => PEOPLE.some(([pid]) => saveTarget(f, pid, m) > 0 || saveActual(f, pid, m) !== '')).map((m) => (
                <tr key={m} className={cn(m === tm && 'bg-accent/50')}>
                  <td className="py-1.5 font-semibold">{label(m)}{m === tm && <span className="block text-[12px] font-normal text-primary">이번 달</span>}</td>
                  {PEOPLE.map(([pid, name]) => {
                    const target = saveTarget(f, pid, m)
                    const actual = saveActual(f, pid, m)
                    const st = STATE[saveState(target, actual, m, tm)]
                    // 넣은 달은 진한 금액 + ✓, 아직이면 계획 금액만 흐리게
                    return (
                      <td key={pid} className="py-1">
                        <button type="button" onClick={() => setCell({ month: m, personId: pid, actual, target })} aria-label={`${label(m)} ${name} 저축 기록 · ${st.label}`}
                          className="flex min-h-11 w-full items-center gap-1 rounded-md px-1 text-left hover:bg-muted">
                          {actual !== '' ? <><b className="num">{fmtWon(actual)}</b><Check className="size-4 shrink-0 text-success" aria-hidden /></> : <span className="num text-muted-foreground/60">{target ? fmtWon(target) : '—'}</span>}
                        </button>
                      </td>
                    )
                  })}
                  <td className="hidden py-1 text-right sm:table-cell">
                    {(() => {
                      const a = PEOPLE.reduce((t, [pid]) => t + won(saveActual(f, pid, m) || 0), 0)
                      const tg = PEOPLE.reduce((t, [pid]) => t + saveTarget(f, pid, m), 0)
                      return a ? <b className="num">{fmtWon(a)}</b> : <span className="num text-muted-foreground/70">{tg ? fmtWon(tg) : '—'}</span>
                    })()}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t text-[13px]">
                <td className="py-2 font-semibold">넣은 돈</td>
                {PEOPLE.map(([pid]) => <td key={pid} className="py-2"><b className="num block">{fmtWon(actualSum(pid))}</b><span className="num text-muted-foreground">/ {fmtWon(targetSum(pid))}</span></td>)}
                <td className="hidden py-2 text-right sm:table-cell"><b className="num">{fmtWon(actualSum('groom') + actualSum('bride'))}</b></td>
              </tr>
            </tfoot>
          </table>
        )}
      </Card>

      {/* 4. 축의금 예상 */}
      <Card className="gap-2 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[17px] font-bold">축의금 예상</h3>
          <Button variant="ghost" size="sm" className="px-2 text-primary" onClick={() => setEditGift(true)}><Pencil className="size-4" />수정</Button>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-[15px] text-muted-foreground"><span className="num">{Number(g.guests) || 0}명 × {fmtWon(g.perGuest)} × {isBlank(g.ratioPct) ? 100 : g.ratioPct}%</span> · {g.expectedDate ? formatKoDate(g.expectedDate, { year: false }) : '받는 날 미정'}</span>
          <b className="num text-lg">{fmtWon(s.giftExpected)}</b>
        </div>
        {s.giftExpected !== s.gift && <p className="text-[13px] text-muted-foreground">받은 축의금은 가진 돈에 들어 있어요. 아직 안 받은 예상 {fmtWon(s.gift)}</p>}
      </Card>
        </TabsContent>
        <TabsContent value="spent">
      {/* 3. 쓴 돈 내역 */}
      <Card className="gap-2 p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[17px] font-bold">쓴 돈 내역</h3>
          <span className="text-sm text-muted-foreground">지금까지 쓴 돈 <b className="num text-foreground">{fmtWon(total(s.spent))}</b></span>
        </div>
        <SplitLine v={s.spent} />
        <div className="divide-y">
          {paid.length === 0 && <EmptyState title="아직 쓴 돈이 없어요">비용에서 ‘결제 완료’로 표시한 내역이 여기에 보여요.</EmptyState>}
          {paid.map(({ item, payment, date }) => (
            <ListRow key={payment.id} onOpen={() => setOpenItem(item.id)} title={`${item.name} ${payment.kind}`}
              meta={<><span>{date ? formatKoDate(date) : '날짜 기록 없음'}</span><span>· {catName(item.categoryId)}</span><Pill tone={payment.paidBy === 'groom' ? 'info' : payment.paidBy === 'bride' ? 'primary' : 'neutral'}>{PAYER_LABEL[payment.paidBy ?? 'both']}</Pill></>}
              right={<b className="text-base">{fmtWon(payment.amount)}</b>} />
          ))}
        </div>
      </Card>
        </TabsContent>
        <TabsContent value="todo">
          <TaskList data={data} update={update} toast={toast} area={null} title="자금 할 일" />
        </TabsContent>
      </Tabs>

      {/* 처음 가진 돈(신랑·신부) + 더 모을 돈 나누는 비율 */}
      <EntitySheet<FinanceData> open={editCash} onOpenChange={setEditCash} value={f} startInEdit title="처음 가진 돈" view={null}
        description="두 칸을 넣으면 합계는 두 칸의 합이에요. 비워 두면 지금 합계를 반반으로 봐요."
        edit={(d, set, valid) => {
          const bp = d.startCashByPerson ?? { groom: '', bride: '' }
          const setBp = (k: 'groom' | 'bride', v: WonOrBlank) => set((x) => ({ ...x, startCashByPerson: { ...(x.startCashByPerson ?? { groom: '', bride: '' }), [k]: v } }))
          return <>
            <div className="grid gap-4 sm:grid-cols-2">
              <MoneyInput label="신랑이 처음 가진 돈" value={bp.groom} onChange={(v) => setBp('groom', v)} onValidity={valid('g')} />
              <MoneyInput label="신부가 처음 가진 돈" value={bp.bride} onChange={(v) => setBp('bride', v)} onValidity={valid('b')} />
            </div>
            <p className="text-sm text-muted-foreground">지금 합계 {fmtWon(f.startCash)}{(!isBlank(bp.groom) || !isBlank(bp.bride)) && <> → <b className="num text-foreground">{fmtWon(won(bp.groom) + won(bp.bride))}</b></>}</p>
            <IntInput label="더 모을 돈 중 신랑 몫" unit="%" min={0} max={100} value={d.groomSharePct ?? 50} onChange={(v) => set((x) => ({ ...x, groomSharePct: v === '' ? undefined : v }))} onValidity={valid('r')} />
            <p className="-mt-2 text-sm text-muted-foreground">신부 몫은 {100 - (d.groomSharePct ?? 50)}%예요. 예: 60이면 6:4로 나눠요.</p>
          </>
        }}
        onSave={(d) => {
          const bp = d.startCashByPerson
          setF((x) => {
            if (d.groomSharePct === undefined) delete x.groomSharePct
            else x.groomSharePct = d.groomSharePct
            if (bp && (!isBlank(bp.groom) || !isBlank(bp.bride))) { x.startCashByPerson = { ...bp }; x.startCash = won(bp.groom) + won(bp.bride) }
            else delete x.startCashByPerson
          })
          toast('저장했어요')
        }} />

      {/* 저축 계획: 시작 달·기간·월 목표 */}
      <EntitySheet<FinanceData> open={editPlan} onOpenChange={setEditPlan} value={f} startInEdit title="저축 계획 수정" view={null}
        edit={(d, set, valid) => <div className="grid gap-4 sm:grid-cols-2">
          <MonthSelect label="저축 시작 달" value={d.savingStart} onChange={(v) => set((x) => ({ ...x, savingStart: v }))} />
          <IntInput label="저축 기간" {...RANGES.savingMonths} value={d.savingMonths} onChange={(v) => set((x) => ({ ...x, savingMonths: v }))} onValidity={valid('m')} />
          {d.people.map((p, i) => (
            <MoneyInput key={p.id} label={`${p.label} 매달 목표`} value={p.monthlyTarget} onValidity={valid(`p${i}`)}
              onChange={(v) => set((x) => ({ ...x, people: x.people.map((q, j) => (j === i ? { ...q, monthlyTarget: v } : q)) }))} />
          ))}
        </div>}
        onSave={(d) => { setF((x) => { x.savingStart = d.savingStart; x.savingMonths = d.savingMonths; x.people = d.people }); toast('저장했어요') }} />

      {/* 축의금 예상 설정 */}
      <EntitySheet<FinanceData> open={editGift} onOpenChange={setEditGift} value={f} startInEdit title="축의금 예상 수정" view={null}
        edit={(d, set, valid) => <div className="grid gap-4 sm:grid-cols-2">
          <IntInput label="예상 하객 수" {...RANGES.guests} value={d.gift.guests} onChange={(v) => set((x) => ({ ...x, gift: { ...x.gift, guests: v } }))} onValidity={valid('g')} />
          <MoneyInput label="평균 축의금" value={d.gift.perGuest} onChange={(v) => set((x) => ({ ...x, gift: { ...x.gift, perGuest: v } }))} onValidity={valid('p')} />
          <IntInput label="실제로 받을 비율" {...RANGES.percent} value={d.gift.ratioPct} onChange={(v) => set((x) => ({ ...x, gift: { ...x.gift, ratioPct: v } }))} onValidity={valid('r')} />
          <DateInput label="받는 날" value={d.gift.expectedDate} onChange={(v) => set((x) => ({ ...x, gift: { ...x.gift, expectedDate: v } }))} />
        </div>}
        onSave={(d) => { setF((x) => { x.gift = { ...x.gift, guests: d.gift.guests, perGuest: d.gift.perGuest, ratioPct: d.gift.ratioPct, expectedDate: d.gift.expectedDate } }); toast('저장했어요') }} />

      {/* 저축 칸: 실제 넣은 돈 */}
      {cell && (
        <EntitySheet<{ actual: WonOrBlank }> open asDialog onOpenChange={(o) => !o && setCell(null)} value={{ actual: cell.actual }} startInEdit view={null}
          title={`${monthText(cell.month)} ${cell.personId === 'groom' ? '신랑' : '신부'} 저축`}
          description={cell.target ? `목표 ${fmtWon(cell.target)}` : '이 달은 저축 계획에 없어요. 넣은 돈이 있으면 적어 주세요.'}
          edit={(d, set, valid) => <>
            <MoneyInput label="실제로 넣은 돈" value={d.actual} onChange={(v) => set(() => ({ actual: v }))} onValidity={valid('a')} autoSelect />
            {cell.target > 0 && <Button type="button" variant="outline" className="justify-self-start" onClick={() => set(() => ({ actual: cell.target }))}>목표대로 {fmtWon(cell.target)}</Button>}
          </>}
          onSave={(d) => {
            setF((x) => {
              let rec = x.savings.find((r) => r.month === cell.month && r.personId === cell.personId)
              if (!rec) { rec = { month: cell.month, personId: cell.personId, actual: '' }; x.savings.push(rec) }
              rec.actual = d.actual
            })
            toast(isBlank(d.actual) ? '저축 기록을 삭제했어요' : `${cell.personId === 'groom' ? '신랑' : '신부'} 가진 돈에 ${fmtWon(d.actual)}을 더했어요`)
          }} />
      )}

      {openItem && <ItemSheetById data={data} update={update} toast={toast} id={openItem} onClose={() => setOpenItem(null)} />}

    </>
  )
}
