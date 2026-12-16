import { GuestImpact } from '../components/GuestImpact'
import { guestImpact, syncGuestItem } from '../lib/guests'
import {
  AlertTriangle, CheckCheck, Gift, Pencil, Plus, RotateCcw, Save, Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { toast as sonner } from 'sonner'
import { Facts, InfoTip, Section, ShowMore } from '../components/common'
import { DetailList, EntitySheet, ListRow } from '../components/EntitySheet'
import { formatKoDate } from '../lib/dates'
import { MemoInput, DateInput, DecimalInput, IntInput, MoneyInput, MonthSelect, TextInput } from '../components/form'
import { Pill } from '../components/status'
import { budgetTotals } from '../lib/finance/budget'
import { cashFlow } from '../lib/finance/cashflow'
import { financeForFlow } from '../lib/finance/people'
import { giftSummary, repaymentCapacity, savingsSummary, securedTimeline } from '../lib/finance/funds'
import { installmentProgress, isInstallment, listPayments } from '../lib/finance/payments'
import { simulate } from '../lib/finance/simulate'
import { uid } from '../lib/format'
import { fmtWon, isBlank, overBy, won } from '../lib/money'
import { longMonth, monthLabeler, monthOf, monthText, todayStr } from '../lib/months'
import { checkText, RANGES } from '../lib/validate'
import type { FinanceData, Loan, MoneyEvent, PlannerData, WonOrBlank } from '../lib/types'
import type { ViewProps } from './types'

interface SavingDraft { month: string; people: { personId: string; label: string; actual: WonOrBlank; target: WonOrBlank; defaultTarget: number }[] }

interface Sim {
  targetTotal: WonOrBlank; startCash: WonOrBlank; groom: WonOrBlank; bride: WonOrBlank; savingMonths: number | ''
  guests: number | ''; perGuest: WonOrBlank; ratioPct: number | ''; creditLimit: WonOrBlank
}
const simFrom = (d: PlannerData): Sim => ({
  targetTotal: d.budget.targetTotal, startCash: d.finance.startCash,
  groom: d.finance.people.find((p) => p.id === 'groom')?.monthlyTarget ?? '',
  bride: d.finance.people.find((p) => p.id === 'bride')?.monthlyTarget ?? '',
  savingMonths: d.finance.savingMonths, guests: d.finance.gift.guests, perGuest: d.finance.gift.perGuest,
  ratioPct: d.finance.gift.ratioPct, creditLimit: d.finance.credit.limit,
})

/** 축의금 전 부족이 대출·할부 한도를 넘을 때 한 줄 안내 (표시만, 계산은 그대로) */
function OverLimitNote({ need, limit }: { need: number; limit: WonOrBlank }) {
  const over = overBy(need, limit)
  return over > 0 ? <span className="mt-1 block font-medium text-destructive">대출·할부 한도 {fmtWon(limit)}보다 {fmtWon(over)} 커요</span> : null
}

function Result({ label, value, hint, tone }: { label: string; value: string; hint?: React.ReactNode; tone?: 'bad' | 'good' | 'warn' }) {
  return (
    <div className={cn('min-w-0 rounded-md p-3 sm:p-4', tone === 'bad' && 'bg-danger-soft', tone === 'warn' && 'bg-warning-soft', tone === 'good' && 'bg-success-soft', !tone && 'bg-muted/60')}>
      <div className="flex items-start gap-1 text-sm font-semibold text-muted-foreground">{tone === 'bad' && <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />}{label}</div>
      <div className={cn('num mt-1 text-xl font-bold tracking-tight', tone === 'bad' && 'text-destructive', tone === 'good' && 'text-success', tone === 'warn' && 'text-warning')}>{value}</div>
      {hint && <div className="mt-1 text-sm text-muted-foreground">{hint}</div>}
    </div>
  )
}

/** 자금 › … › '대출·시뮬레이션·월별 흐름': 받은 축의금 기록, 대출·할부, 월별 자금 흐름, 시뮬레이션(가정) */
export function FundsDetail({ data, update, toast }: ViewProps) {
  const today = todayStr()
  const tm = monthOf(today)
  const f = data.finance
  const [sim, setSim] = useState<Sim>(() => simFrom(data))
  const [simBad, setSimBad] = useState<Record<string, boolean>>({})
  const [openMonth, setOpenMonth] = useState<string | null>(null)
  // '직접 입력'은 보기 화면을 건너뛰고 입력 화면을 바로 연다 (B9)
  const [monthEdit] = useState(false)
  const [editSettings, setEditSettings] = useState<'saving' | 'gift' | 'credit' | null>(null)
  const [openEvent, setOpenEvent] = useState<{ kind: 'gift'; ev: MoneyEvent } | null>(null)
  const [openLoan, setOpenLoan] = useState<Loan | null>(null)
  const saved = simFrom(data)
  const simDirty = JSON.stringify(sim) !== JSON.stringify(saved)

  const save = savingsSummary(f, tm)
  const gift = giftSummary(f)
  const secured = securedTimeline(f)
  const flow = useMemo(() => cashFlow(data.budget, financeForFlow(data, tm), tm), [data, tm])
  const capacity = repaymentCapacity(f)

  const simResult = simulate({
    targetTotal: won(sim.targetTotal), startCash: won(sim.startCash), groomMonthly: won(sim.groom), brideMonthly: won(sim.bride),
    savingMonths: Number(sim.savingMonths) || 0, guests: Number(sim.guests) || 0, perGuest: won(sim.perGuest),
    ratioPct: isBlank(sim.ratioPct) ? 100 : Number(sim.ratioPct), creditLimit: won(sim.creditLimit),
    repaymentMonthly: capacity, repaymentStart: f.repayment.startMonth, weddingMonth: monthOf(f.weddingDate),
  })
  // 결제 일정 기준 축의금 전 부족: 시뮬레이션 입력을 자금 설정에 덮어써서 현금흐름 계산 (저장하지 않음)
  const { simFlow, simExpected, impact } = useMemo(() => {
    const g: FinanceData = structuredClone(f)
    g.startCash = sim.startCash; g.savingMonths = sim.savingMonths
    g.people = g.people.map((p) => ({ ...p, monthlyTarget: p.id === 'groom' ? sim.groom : p.id === 'bride' ? sim.bride : p.monthlyTarget }))
    g.savings = g.savings.map((s) => ({ ...s, target: '' }))
    g.gift = { ...g.gift, guests: sim.guests, perGuest: sim.perGuest, ratioPct: sim.ratioPct }
    g.credit = { ...g.credit, limit: sim.creditLimit }
    const draft = { ...data, budget: structuredClone(data.budget), finance: g }
    syncGuestItem(draft)
    return {
      simFlow: cashFlow(draft.budget, financeForFlow(draft, tm), tm),
      impact: guestImpact(draft),
      simExpected: budgetTotals(draft.budget).expected,
    }
  }, [data, f, sim, tm])

  function applySim() {
    update((d) => {
      d.budget.targetTotal = sim.targetTotal
      d.finance.startCash = sim.startCash
      d.finance.savingMonths = sim.savingMonths
      for (const p of d.finance.people) {
        if (p.id === 'groom') p.monthlyTarget = sim.groom
        if (p.id === 'bride') p.monthlyTarget = sim.bride
      }
      d.finance.gift.guests = sim.guests
      d.finance.gift.perGuest = sim.perGuest
      d.finance.gift.ratioPct = sim.ratioPct
      d.finance.credit.limit = sim.creditLimit
    })
    toast('시뮬레이션 값을 설정에 반영했어요')
  }


  const setF = (fn: (x: FinanceData) => void) => update((d) => fn(d.finance))
  /** 그 달 실적이 빈 칸만 목표로 채우기 (되돌리기 가능) */
  function fillTargets(month: string) {
    const row = save.rows.find((r) => r.month === month)
    if (!row) return
    const prev = structuredClone(f.savings)
    setF((x) => {
      for (const p of row.people) {
        let rec = x.savings.find((s2) => s2.month === month && s2.personId === p.id)
        if (!rec) { rec = { month, personId: p.id, actual: '' }; x.savings.push(rec) }
        if (isBlank(rec.actual)) rec.actual = p.target
      }
    })
    sonner.success(`${longMonth(month)} 실적을 목표대로 채웠어요`, { action: { label: '되돌리기', onClick: () => setF((x) => { x.savings = prev }) }, duration: 6000 })
  }
  const monthRow = openMonth ? save.rows.find((r) => r.month === openMonth) : undefined
  const monthDraft = (month: string): SavingDraft => ({
    month,
    people: f.people.map((p) => {
      const rec = f.savings.find((s2) => s2.month === month && s2.personId === p.id)
      return { personId: p.id, label: p.label, actual: rec?.actual ?? '', target: rec?.target ?? '', defaultTarget: won(p.monthlyTarget) }
    }),
  })
  const loanCur = openLoan && openLoan.id ? (f.credit.loans.find((l) => l.id === openLoan.id) ?? openLoan) : openLoan
  const simOk = (k: string) => (ok: boolean) => setSimBad((p) => ({ ...p, [k]: !ok }))
  const simBlocked = Object.values(simBad).some(Boolean)

  const installments = listPayments(data.budget).filter((x) => isInstallment(x.payment))

  // 시뮬레이션 머리: 가정 문장(중립 색) + 지금 항목 기준 실제 값을 함께 — 빨간 KPI로 보이지 않게
  const simTargetGap = simResult.withGift - won(sim.targetTotal)
  const simHeadline = (
    <div className="grid gap-1 rounded-md bg-muted/60 px-3 py-3">
      <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
        <Pill tone="neutral">가정</Pill>
        <span>목표 예산 <span className="num">{fmtWon(sim.targetTotal)}</span>을 다 쓰면 <b className="num">{fmtWon(Math.abs(simTargetGap))}</b> {simTargetGap < 0 ? '모자라요' : '남아요'}</span>
      </p>
    </div>
  )
  const flowLabel = monthLabeler([f.startMonth, ...flow.rows.map((r) => r.month)])
  return (
    <>

      <div className="grid items-start gap-6 @4xl:grid-cols-2">
        <Section id="fund-gift" title="축의금" collapsible defaultOpen={false} info="예상 축의금은 확정 자금이 아니에요. 실제로 받은 금액은 ‘받은 기록’에 따로 적어요."
          summary={<Facts items={[['예상', fmtWon(gift.expected)], ['받음', fmtWon(gift.received), gift.received ? 'good' : undefined]]} />}
          actions={<Button variant="outline" size="sm" onClick={() => setEditSettings('gift')}><Pencil className="size-4" />수정</Button>}>
          <div className="grid gap-2 @md:grid-cols-2">
            <Result label="예상" value={fmtWon(gift.expected)} hint={`${f.gift.guests || 0}명 × ${fmtWon(f.gift.perGuest)} × ${isBlank(f.gift.ratioPct) ? 100 : f.gift.ratioPct}%`} />
            <Result label="실제 수령" value={fmtWon(gift.received)} tone={gift.received ? 'good' : undefined} hint={`남은 예상 ${fmtWon(gift.remainingExpected)}`} />
          </div>
          <p className="text-sm text-muted-foreground">수령 예정일 {f.gift.expectedDate ? formatKoDate(f.gift.expectedDate) : '미입력'}</p>
          <div className="flex items-center justify-between gap-2 border-t pt-3">
            <h4 className="font-bold">받은 기록</h4>
            <Button variant="outline" size="sm" onClick={() => setOpenEvent({ kind: 'gift', ev: { id: '', date: today, amount: '', notes: '' } })}><Plus className="size-4" />기록 추가</Button>
          </div>
          {f.gift.received.length === 0 ? <p className="text-sm text-muted-foreground">아직 받은 기록이 없어요.</p> : (
            <ShowMore items={f.gift.received} noun="기록" render={(e) => <ListRow key={e.id} onOpen={() => setOpenEvent({ kind: 'gift', ev: e })} title={e.date ? formatKoDate(e.date) : '날짜 없음'} meta={e.notes ? <span><span className="whitespace-pre-line [overflow-wrap:anywhere]">{e.notes}</span></span> : undefined} right={<b>{fmtWon(e.amount)}</b>} />} />
          )}
        </Section>

        <Section id="fund-credit" title="대출·할부" collapsible defaultOpen={flow.overLimit > 0} info="대출·할부는 지급 시기를 나누는 수단이에요. 지출에 더하지 않아요."
          summary={<Facts items={[['결혼식 때 남은 부채', fmtWon(flow.debtAtWedding), flow.overLimit ? 'bad' : undefined], ['한도', fmtWon(f.credit.limit)]]} />}
          actions={<Button variant="outline" size="sm" onClick={() => setEditSettings('credit')}><Pencil className="size-4" />수정</Button>}>
          <div className="grid gap-2 @md:grid-cols-2">
            <Result label="결혼식 때 남은 부채" value={fmtWon(flow.debtAtWedding)} tone={flow.overLimit ? 'bad' : undefined} hint={flow.overLimit ? `한도 초과 ${fmtWon(flow.overLimit)}` : `한도 ${fmtWon(f.credit.limit)}`} />
            <Result label="상환 완료" value={flow.payoffMonth ? longMonth(flow.payoffMonth) : flow.debtAtWedding ? '계산 범위 밖' : '해당 없음'} hint={`${longMonth(f.repayment.startMonth)}부터 1인 월 ${fmtWon(f.repayment.monthlyByPerson)}`} />
          </div>
          <div className="flex items-center justify-between gap-2 border-t pt-3">
            <h4 className="font-bold">받은 대출</h4>
            <Button variant="outline" size="sm" onClick={() => setOpenLoan({ id: '', name: '결혼자금 대출', principal: '', ratePct: '', executedDate: '', repayments: [], notes: '' })}><Plus className="size-4" />대출 추가</Button>
          </div>
          {f.credit.loans.length === 0 ? <p className="text-sm text-muted-foreground">받은 대출이 없어요. 대출을 받으면 추가하세요.</p> : (
            <ShowMore items={f.credit.loans} noun="대출" render={(l) => {
              const repaid = l.repayments.reduce((s2, r) => s2 + won(r.amount), 0)
              return <ListRow key={l.id} onOpen={() => setOpenLoan(l)} title={l.name || '대출'}
                meta={<>{l.executedDate && <span className="keep">받은 날 {formatKoDate(l.executedDate, { year: false })}</span>}{l.ratePct !== '' && <span className="keep">연 {l.ratePct}%</span>}</>}
                right={<><b>{fmtWon(l.principal)}</b><div className="text-[13px] text-muted-foreground">남은 {fmtWon(Math.max(0, won(l.principal) - repaid))}</div></>} />
            }} />
          )}
          {installments.length > 0 && <>
            <h4 className="border-t pt-3 font-bold">카드 할부 (예산 항목의 결제)</h4>
            <ShowMore items={installments} noun="할부" render={({ item, payment: p }) => {
              const pr = installmentProgress(p, tm)
              return <div key={p.id} className="py-3"><div className="font-semibold">{item.name} · {p.kind}</div>
                <div className="tnum text-sm text-muted-foreground"><span className="keep">총 {fmtWon(p.amount)}</span> · <span className="keep">{p.months}개월</span> · <span className="keep">{p.paid ? `남은 할부 ${fmtWon(pr.left)}` : '결제 전'}</span></div></div>
            }} />
          </>}
        </Section>
      </div>

      <Section id="fund-flow" title="월별 자금 흐름" collapsible defaultOpen={false}
        info="모일 돈 누적(지출을 빼지 않은 돈)과 현금 잔액(지출을 뺀 돈)을 따로 봐요. 결제 예정일이 없는 금액은 결혼식 날 낸다고 가정해요. 금액은 항목 합계 기준이에요."
        summary={<Facts items={[
          ['축의금 받기 전 모자라는 돈', fmtWon(flow.preGiftShortfall), flow.preGiftShortfall ? 'warn' : 'good'],
          ['결혼식 때 모자라는 돈', fmtWon(flow.finalShortfall), flow.finalShortfall ? 'bad' : 'good'],
        ]} />}>
        <div className="grid grid-cols-1 gap-2 @2xl:grid-cols-3">
          <Result label="축의금 받기 전 최저 잔액" value={fmtWon(flow.preGiftLow.amount)} tone={flow.preGiftLow.amount < 0 ? 'bad' : 'good'} hint={monthText(flow.preGiftLow.month)} />
          <Result label="축의금 받기 전 모자라는 돈" value={fmtWon(flow.preGiftShortfall)} tone={flow.preGiftShortfall ? 'warn' : 'good'} hint={<OverLimitNote need={flow.preGiftShortfall} limit={f.credit.limit} />} />
          <Result label="결혼식 때 모자라는 돈" value={fmtWon(flow.finalShortfall)} tone={flow.finalShortfall ? 'bad' : 'good'} hint="항목 합계 기준" />
        </div>
        {/* 모바일: 달마다 한 줄 (가로 스크롤 표 대신) */}
        <ul className="divide-y border-y sm:hidden">
          <li className="flex items-center justify-between gap-3 bg-muted/40 px-3 py-2 text-sm"><span className="num">{flowLabel(f.startMonth)} 시작 잔액</span><b className="num">{fmtWon(f.startCash)}</b></li>
          {flow.rows.map((r) => {
            const plus = r.savings + r.gift + r.loanIn
            const minus = r.outflow + r.repay
            return (
              <li key={r.month} className={cn('grid gap-1 px-3 py-2', r.month === tm && 'bg-accent/60', r.short && 'bg-danger-soft/60')}>
                <div className="flex items-center justify-between gap-3">
                  <span className="num font-semibold">{flowLabel(r.month)}{r.month === flow.giftMonth && <span className="ml-1 text-[13px] font-normal text-primary">축의금 받음</span>}</span>
                  <span className="flex items-center gap-2">{r.short && <Pill tone="danger">부족</Pill>}<b className={cn('num', r.short && 'text-destructive')}>{fmtWon(r.closing)}</b></span>
                </div>
                {(plus > 0 || minus > 0) && <div className="num text-[13px] text-muted-foreground">{plus > 0 && `+${fmtWon(plus)}`}{plus > 0 && minus > 0 && ' · '}{minus > 0 && `−${fmtWon(minus)}`}{r.debt ? ` · 부채 ${fmtWon(r.debt)}` : ''}{r.month === flow.giftMonth ? ` · 받기 전 ${fmtWon(r.beforeGift)}` : ''}</div>}
              </li>
            )
          })}
        </ul>
        {/* PC: 전체 표 (높이 고정 + 머리줄 고정) */}
        <div className="max-h-[32rem] overflow-auto rounded-xl border max-sm:hidden">
          <table className="w-full min-w-[920px] text-[15px]">
            <thead className="sticky top-0 z-10 bg-muted text-left text-sm text-muted-foreground">
              <tr>{['월', '모일 돈 누적', '저축', '축의금', '받은 대출', '낼 돈·할부', '갚는 돈·이자', '결혼 후 부담', '현금 잔액', '남은 부채', ''].map((h, i) => <th key={i} className={cn('px-3 py-2 font-semibold whitespace-nowrap', i > 0 && i < 10 && 'text-right')}>{h}</th>)}</tr>
            </thead>
            <tbody className="num">
              <tr className="border-t bg-muted/30"><td className="px-3 py-2 whitespace-nowrap">{flowLabel(f.startMonth)} (시작)</td><td className="px-3 py-2 text-right">{fmtWon(secured[0]?.cumulative)}</td><td colSpan={6} className="px-3 py-2 text-sm text-muted-foreground">보유 자금</td><td className="px-3 py-2 text-right font-bold">{fmtWon(f.startCash)}</td><td className="px-3 py-2 text-right">—</td><td /></tr>
              {flow.rows.map((r) => {
                const sec = secured.find((s) => s.month === r.month)
                const c = (v: number) => (v ? fmtWon(v) : '—')
                return (
                  <tr key={r.month} className={cn('border-t', r.month === tm && 'bg-accent/50', r.short && 'bg-danger-soft/50')}>
                    <td className="px-3 py-2 whitespace-nowrap">{flowLabel(r.month)}{r.month === flow.giftMonth && <Gift className="ml-1 inline size-4 text-primary" aria-label="축의금" />}</td>
                    <td className="px-3 py-2 text-right">{sec ? fmtWon(sec.cumulative) : '—'}</td>
                    <td className="px-3 py-2 text-right">{c(r.savings)}</td>
                    <td className="px-3 py-2 text-right">{c(r.gift)}</td>
                    <td className="px-3 py-2 text-right">{c(r.loanIn)}</td>
                    <td className="px-3 py-2 text-right" title={r.outs.map((o) => `${o.itemName} ${o.label} ${fmtWon(o.amount)}${o.assumed ? ' (가정)' : ''}`).join('\n')}>{c(r.outflow)}</td>
                    <td className="px-3 py-2 text-right">{c(r.repay)}</td>
                    <td className="px-3 py-2 text-right">{c(r.contrib)}</td>
                    <td className={cn('px-3 py-2 text-right font-bold whitespace-nowrap', r.short && 'text-destructive')}>{fmtWon(r.closing)}{r.month === flow.giftMonth && <div className="text-[13px] font-normal text-muted-foreground">축의금 전 {fmtWon(r.beforeGift)}</div>}</td>
                    <td className="px-3 py-2 text-right">{c(r.debt)}</td>
                    <td className="px-3 py-2">{r.short ? <Pill tone="danger" icon={AlertTriangle}>부족</Pill> : r.debt ? <Pill tone="info">상환 중</Pill> : null}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="fund-sim" title="자금 시뮬레이션" collapsible defaultOpen={false}
        info="값을 바꾸면 결과가 바로 바뀌어요. ‘설정에 반영’을 눌러야 저장돼요. 여기 모자라는 돈은 목표 예산 기준이에요(항목 합계 기준과 다를 수 있어요)."
        summary={simHeadline}
        actions={<>
          {simDirty && <Pill tone="warning">가정 값 · 저장 안 됨</Pill>}
          <Button variant="outline" size="sm" disabled={!simDirty} onClick={() => { setSim(saved); setSimBad({}) }}><RotateCcw className="size-4" />되돌리기</Button>
          <Button size="sm" disabled={!simDirty || simBlocked} onClick={applySim}><Save className="size-4" />설정에 반영</Button>
        </>}>
        <div className="grid grid-cols-1 gap-x-3 gap-y-4 @md:grid-cols-2 @3xl:grid-cols-3">
          <MoneyInput label="전체 목표 예산" value={sim.targetTotal} onChange={(v) => setSim({ ...sim, targetTotal: v })} onValidity={simOk('t')} />
          <MoneyInput label="처음 가진 돈" value={sim.startCash} onChange={(v) => setSim({ ...sim, startCash: v })} onValidity={simOk('c')} />
          <IntInput label="저축 기간" {...RANGES.savingMonths} value={sim.savingMonths} onChange={(v) => setSim({ ...sim, savingMonths: v })} onValidity={simOk('m')} />
          <MoneyInput label="신랑 월 저축액" value={sim.groom} onChange={(v) => setSim({ ...sim, groom: v })} onValidity={simOk('g')} />
          <MoneyInput label="신부 월 저축액" value={sim.bride} onChange={(v) => setSim({ ...sim, bride: v })} onValidity={simOk('b')} />
          <MoneyInput label="빌릴 수 있는 한도" value={sim.creditLimit} onChange={(v) => setSim({ ...sim, creditLimit: v })} onValidity={simOk('l')} />
          <IntInput label="예상 하객 수" {...RANGES.guests} value={sim.guests} onChange={(v) => setSim({ ...sim, guests: v })} onValidity={simOk('n')} />
          <MoneyInput label="평균 축의금" value={sim.perGuest} onChange={(v) => setSim({ ...sim, perGuest: v })} onValidity={simOk('p')} />
          <IntInput label="축의금 실제로 받을 비율" {...RANGES.percent} value={sim.ratioPct} onChange={(v) => setSim({ ...sim, ratioPct: v })} onValidity={simOk('r')} />
        </div>
        {data.budget.benchmarks.length > 0 && (
          <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1">
            <span className="self-center pr-1 text-sm font-semibold whitespace-nowrap text-muted-foreground">목표 예산 기준</span>
            {data.budget.benchmarks.map((b) => (
              <button key={b.label} onClick={() => setSim({ ...sim, targetTotal: b.amount })}
                className={cn('h-11 shrink-0 rounded-full border px-4 text-[15px] font-semibold whitespace-nowrap', Number(sim.targetTotal) === b.amount ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:text-foreground')}>
                {b.label} <span className="num">{fmtWon(b.amount)}</span>
              </button>
            ))}
          </div>
        )}
        {simHeadline}
        <GuestImpact impact={impact} />
        <div className="grid grid-cols-1 gap-3 @md:grid-cols-2 @4xl:grid-cols-4">
          <Result label="결혼식 전 확보 예정" value={fmtWon(simResult.preWedding)} hint={`보유 + 저축 ${fmtWon(simResult.savingsTotal)}`} />
          <Result label="축의금 포함 확보 예정" value={fmtWon(simResult.withGift)} hint={`예상 축의금 ${fmtWon(simResult.gift)} (확정 아님)`} />
          <Result label="축의금 받기 전 모자라는 돈" value={fmtWon(simFlow.preGiftShortfall)} tone={simFlow.preGiftShortfall ? 'warn' : 'good'}
            hint={<>결제 일정 기준{simFlow.preGiftShortfall ? ` · 최저 ${monthText(simFlow.preGiftLow.month)}` : ''} · 목표액을 모두 미리 낼 때 {fmtWon(simResult.preGiftShortfallWorst)}
              <OverLimitNote need={simFlow.preGiftShortfall} limit={sim.creditLimit} /></>} />
          <Result label="목표 예산을 다 쓸 때 모자라는 돈 (가정)" value={fmtWon(simResult.finalShortfall)} hint="목표 예산 − 축의금 포함 확보 예정" />
          <Result label="목표 예산 기준 추가 월 저축" value={fmtWon(simResult.extraMonthlySaving)} hint={`대출 없이 메우려면 · ${sim.savingMonths || 0}개월`} />
          <Result label="대출·할부가 필요한 금액 (가정)" value={fmtWon(simResult.financingNeeded)}
            hint={simResult.overLimit ? `한도 ${fmtWon(sim.creditLimit)}보다 ${fmtWon(simResult.overLimit)} 많아요` : `한도 ${fmtWon(sim.creditLimit)} 이내 · 최대 가용 ${fmtWon(simResult.maxAvailable)}`} />
          <Result label="예상 부채 상환 완료" value={simResult.repayment.endMonth ? longMonth(simResult.repayment.endMonth) : simResult.financingNeeded ? '기간 내 불가' : '해당 없음'}
            tone={simResult.repayment.endMonth && simResult.repayment.endMonth > f.repayment.goalMonth ? 'warn' : undefined}
            hint={`${longMonth(f.repayment.startMonth)}부터 월 ${fmtWon(capacity)} · 목표 ${longMonth(f.repayment.goalMonth)}`} />
          <Result label="하객 수 반영 예상 비용" value={fmtWon(simExpected)} hint={`저축과 축의금 반영 후 부족액 ${fmtWon(simFlow.finalShortfall)}`} />
        </div>
        {simResult.repayment.rows.length > 0 && (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[360px] text-[15px]">
              <thead className="bg-muted text-left text-sm text-muted-foreground"><tr><th className="px-3 py-2">월</th><th className="px-3 py-2 text-right">상환액</th><th className="px-3 py-2 text-right">남은 원금</th></tr></thead>
              <tbody>{simResult.repayment.rows.map((r) => <tr key={r.month} className="border-t"><td className="px-3 py-2">{longMonth(r.month)}</td><td className="num px-3 py-2 text-right">{fmtWon(r.payment)}</td><td className="num px-3 py-2 text-right font-semibold">{fmtWon(r.remaining)}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </Section>

      {monthRow && (
        <EntitySheet<SavingDraft> open startInEdit={monthEdit} onOpenChange={(o) => !o && setOpenMonth(null)} value={monthDraft(monthRow.month)}
          title={`${longMonth(monthRow.month)} 저축`} badges={monthRow.missing ? <Pill tone="warning">미입력</Pill> : undefined}
          view={<DetailList rows={monthRow.people.flatMap((p) => [[`${p.label} 실적`, isBlank(p.actual) ? '' : fmtWon(p.actual)], [`${p.label} 목표`, fmtWon(p.target)]] as [string, string][])} />}
          viewFooter={<Button variant="outline" onClick={() => fillTargets(monthRow.month)}><CheckCheck className="size-4" />목표대로</Button>}
          editLabel="실적 입력"
          edit={(d, set, valid) => <div className="grid gap-4">
            {d.people.map((p, i) => (
              <div key={p.personId} className="grid grid-cols-2 gap-3 rounded-xl border p-3">
                <MoneyInput label={`${p.label} 실적`} value={p.actual} placeholder="얼마 모았나요?" onValidity={valid(`a${i}`)}
                  onChange={(v) => set((x) => ({ ...x, people: x.people.map((q, j) => (j === i ? { ...q, actual: v } : q)) }))} />
                <MoneyInput label="이 달 목표" value={p.target} placeholder={`기본 ${fmtWon(p.defaultTarget)}`} onValidity={valid(`t${i}`)}
                  onChange={(v) => set((x) => ({ ...x, people: x.people.map((q, j) => (j === i ? { ...q, target: v } : q)) }))} />
              </div>
            ))}
            <p className="text-sm text-muted-foreground">이 달 목표를 비우면 기본 월 목표({d.people.map((p) => `${p.label} ${fmtWon(p.defaultTarget)}`).join(', ')})를 써요.</p>
          </div>}
          onSave={(d) => { setF((x) => {
            for (const p of d.people) {
              let rec = x.savings.find((s2) => s2.month === d.month && s2.personId === p.personId)
              if (!rec) { rec = { month: d.month, personId: p.personId, actual: '' }; x.savings.push(rec) }
              rec.actual = p.actual
              rec.target = p.target
            }
          }); toast('저장했어요') }} />
      )}

      <EntitySheet<FinanceData> open={editSettings === 'saving'} onOpenChange={(o) => !o && setEditSettings(null)} value={f} startInEdit title="가진 돈·저축 목표 수정" view={null}
        edit={(d, set, valid) => <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <MoneyInput label="두 사람이 처음 가진 돈" value={d.startCash} onChange={(v) => set((x) => ({ ...x, startCash: v }))} onValidity={valid('c')} />
            <p className="mt-1 flex items-center gap-0.5 text-[13px] text-muted-foreground">‘결제 완료’로 표시하면 잔액에서 자동으로 차감돼요.<InfoTip className="-my-1" label="가진 돈 자동 조정 설명">가진 돈 기준 달 안이나 그 전에 낸 결제는 그만큼 가진 돈에서 빼요(다시 미결제로 바꾸거나 삭제하면 더해요). 기준 달 이후에 낸 결제는 월별 자금 흐름에서 빼므로 가진 돈은 그대로예요. 직접 수정한 가진 돈은 건드리지 않아요.</InfoTip></p>
          </div>
          <MonthSelect label="가진 돈 기준 달" value={d.startMonth} onChange={(v) => set((x) => ({ ...x, startMonth: v }))} />
          <MonthSelect label="저축 시작월" value={d.savingStart} onChange={(v) => set((x) => ({ ...x, savingStart: v }))} />
          <IntInput label="저축 기간" {...RANGES.savingMonths} value={d.savingMonths} onChange={(v) => set((x) => ({ ...x, savingMonths: v }))} onValidity={valid('m')} />
          {d.people.map((p, i) => (
            <MoneyInput key={p.id} label={`${p.label} 월 저축 목표`} value={p.monthlyTarget} onValidity={valid(`p${i}`)}
              onChange={(v) => set((x) => ({ ...x, people: x.people.map((q, j) => (j === i ? { ...q, monthlyTarget: v } : q)) }))} />
          ))}
        </div>}
        onSave={(d) => { setF((x) => { x.startCash = d.startCash; x.startMonth = d.startMonth; x.savingStart = d.savingStart; x.savingMonths = d.savingMonths; x.people = d.people }); toast('저장했어요') }} />

      <EntitySheet<FinanceData> open={editSettings === 'gift'} onOpenChange={(o) => !o && setEditSettings(null)} value={f} startInEdit title="축의금 설정 수정" view={null}
        edit={(d, set, valid) => <div className="grid gap-4 sm:grid-cols-2">
          <IntInput label="예상 하객 수" {...RANGES.guests} value={d.gift.guests} onChange={(v) => set((x) => ({ ...x, gift: { ...x.gift, guests: v } }))} onValidity={valid('g')} />
          <MoneyInput label="평균 축의금" value={d.gift.perGuest} onChange={(v) => set((x) => ({ ...x, gift: { ...x.gift, perGuest: v } }))} onValidity={valid('p')} />
          <IntInput label="실제로 받을 비율" {...RANGES.percent} value={d.gift.ratioPct} onChange={(v) => set((x) => ({ ...x, gift: { ...x.gift, ratioPct: v } }))} onValidity={valid('r')} />
          <DateInput label="수령 예정일" value={d.gift.expectedDate} onChange={(v) => set((x) => ({ ...x, gift: { ...x.gift, expectedDate: v } }))} />
        </div>}
        onSave={(d) => { setF((x) => { x.gift = { ...x.gift, guests: d.gift.guests, perGuest: d.gift.perGuest, ratioPct: d.gift.ratioPct, expectedDate: d.gift.expectedDate } }); toast('저장했어요') }} />

      <EntitySheet<FinanceData> open={editSettings === 'credit'} onOpenChange={(o) => !o && setEditSettings(null)} value={f} startInEdit title="대출·할부 설정 수정" view={null}
        edit={(d, set, valid) => <div className="grid gap-4 sm:grid-cols-2">
          <MoneyInput label="대출·할부 한도" value={d.credit.limit} onChange={(v) => set((x) => ({ ...x, credit: { ...x.credit, limit: v } }))} onValidity={valid('l')} />
          <MoneyInput label="결혼 후 1인 월 상환액" value={d.repayment.monthlyByPerson} onChange={(v) => set((x) => ({ ...x, repayment: { ...x.repayment, monthlyByPerson: v } }))} onValidity={valid('m')} />
          <MonthSelect label="상환 시작월" value={d.repayment.startMonth} onChange={(v) => set((x) => ({ ...x, repayment: { ...x.repayment, startMonth: v } }))} />
          <MonthSelect label="상환 목표월" value={d.repayment.goalMonth} onChange={(v) => set((x) => ({ ...x, repayment: { ...x.repayment, goalMonth: v } }))} />
        </div>}
        onSave={(d) => { setF((x) => { x.credit.limit = d.credit.limit; x.repayment = { ...x.repayment, ...d.repayment } }); toast('저장했어요') }} />

      {openEvent && (
        <EntitySheet<MoneyEvent> open onOpenChange={(o) => !o && setOpenEvent(null)} value={openEvent.ev} startInEdit={!openEvent.ev.id}
          title={openEvent.ev.id ? `축의금 수령 ${fmtWon(openEvent.ev.amount)}` : '축의금 수령 기록 추가'}
          view={<DetailList rows={[['받은 날', openEvent.ev.date ? formatKoDate(openEvent.ev.date) : ''], ['금액', fmtWon(openEvent.ev.amount)], ['메모', openEvent.ev.notes]]} />}
          validate={(d) => (isBlank(d.amount) ? ['금액을 입력해 주세요'] : [])}
          edit={(d, set, valid) => <>
            <DateInput label="받은 날" value={d.date} onChange={(v) => set((x) => ({ ...x, date: v }))} warning={d.date > today ? '오늘보다 뒤 날짜예요' : undefined} />
            <MoneyInput label="금액" required value={d.amount} onChange={(v) => set((x) => ({ ...x, amount: v }))} onValidity={valid('a')} />
            <MemoInput max={60} value={d.notes} onChange={(v) => set((x) => ({ ...x, notes: v }))} />
          </>}
          onSave={(d) => { setF((x) => { const i = x.gift.received.findIndex((e) => e.id === d.id); if (i >= 0) x.gift.received[i] = d; else x.gift.received.push({ ...d, id: uid('g') }) }); toast('저장했어요') }}
          onDelete={openEvent.ev.id ? () => { setF((x) => { x.gift.received = x.gift.received.filter((e) => e.id !== openEvent.ev.id) }); toast('삭제했어요') } : undefined} />
      )}

      {loanCur && (
        <EntitySheet<Loan> open onOpenChange={(o) => !o && setOpenLoan(null)} value={loanCur} startInEdit={!loanCur.id}
          title={loanCur.id ? loanCur.name || '대출' : '받은 대출 추가'}
          view={<>
            <DetailList rows={[['받은 금액', fmtWon(loanCur.principal)], ['연이율', loanCur.ratePct === '' ? '' : `${loanCur.ratePct}%`], ['받은 날', loanCur.executedDate ? formatKoDate(loanCur.executedDate) : ''], ['메모', loanCur.notes]]} />
            <div>
              <h4 className="mb-2 font-bold">상환 기록</h4>
              {loanCur.repayments.length === 0 ? <p className="text-sm text-muted-foreground">아직 상환 기록이 없어요.</p>
                : <DetailList rows={loanCur.repayments.map((r) => [r.date ? formatKoDate(r.date) : '날짜 없음', fmtWon(r.amount)] as [string, string])} />}
            </div>
          </>}
          validate={(d) => [checkText(d.name, { required: true, max: 30, label: '이름' }).error].filter((x): x is string => !!x)}
          edit={(d, set, valid) => <>
            <TextInput label="이름" required max={30} value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
            <div className="grid gap-4 sm:grid-cols-3">
              <MoneyInput label="받은 금액" value={d.principal} onChange={(v) => set((x) => ({ ...x, principal: v }))} onValidity={valid('p')} />
              <DecimalInput label="연이율" unit="%" min={0} max={30} value={d.ratePct === '' ? '' : Number(d.ratePct)} onChange={(v) => set((x) => ({ ...x, ratePct: v }))} onValidity={valid('rate')} />
              <DateInput label="받은 날" value={d.executedDate} onChange={(v) => set((x) => ({ ...x, executedDate: v }))} />
            </div>
            <div className="flex items-center justify-between border-t pt-4"><h4 className="font-bold">상환 기록</h4>
              <Button type="button" variant="outline" size="sm" onClick={() => set((x) => ({ ...x, repayments: [...x.repayments, { id: uid('r'), date: today, amount: '', notes: '' }] }))}><Plus className="size-4" />추가</Button></div>
            {d.repayments.map((r, i) => (
              <div key={r.id} className="grid grid-cols-2 gap-3 rounded-xl border p-3">
                <DateInput label="날짜" value={r.date} onChange={(v) => set((x) => ({ ...x, repayments: x.repayments.map((q, j) => (j === i ? { ...q, date: v } : q)) }))} />
                <MoneyInput label="금액" value={r.amount} onValidity={valid(`r${i}`)} onChange={(v) => set((x) => ({ ...x, repayments: x.repayments.map((q, j) => (j === i ? { ...q, amount: v } : q)) }))} />
                <Button type="button" variant="ghost" className="col-span-2 justify-self-end text-muted-foreground hover:text-destructive" onClick={() => set((x) => ({ ...x, repayments: x.repayments.filter((_, j) => j !== i) }))}><Trash2 className="size-4" />이 기록 삭제</Button>
              </div>
            ))}
          </>}
          onSave={(d) => { setF((x) => { const i = x.credit.loans.findIndex((l) => l.id === d.id); const clean = { ...d, name: checkText(d.name, { max: 30 }).value }; if (i >= 0) x.credit.loans[i] = clean; else x.credit.loans.push({ ...clean, id: uid('loan') }) }); toast('저장했어요') }}
          onDelete={loanCur.id ? () => { setF((x) => { x.credit.loans = x.credit.loans.filter((l) => l.id !== loanCur.id) }); toast('삭제했어요') } : undefined}
          deleteConfirm="상환 기록도 함께 삭제돼요." />
      )}

    </>
  )
}
