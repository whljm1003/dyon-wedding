import { GuestImpact } from '../components/GuestImpact'
import { guestImpact } from '../lib/guests'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { EntitySheet } from '../components/EntitySheet'
import { MoneyInput, TextInput } from '../components/form'
import { savingsSummary } from '../lib/finance/funds'
import { remainingDebt, expenseReview, extraSaving } from '../lib/finance/dashboard'
import { total, type MoneySummary } from '../lib/finance/people'
import { fmtWon, isBlank } from '../lib/money'
import { monthOf, monthText, todayStr } from '../lib/months'
import type { BudgetCategory, BudgetData, Num } from '../lib/types'
import type { ViewProps } from './types'

export function BudgetEditors({ data, update, toast, openCat, setOpenCat, editTarget, setEditTarget }: ViewProps & {
  openCat: string | null; setOpenCat: (id: string | null) => void
  editTarget: boolean; setEditTarget: (v: boolean) => void
}) {
  const b = data.budget
  const cat = b.categories.find(c => c.id === openCat)
  const t = expenseReview(b)
  const weddingExpected = t.expected
  const overTarget = t.difference ?? 0

  return <>
      {cat && (
        <EntitySheet<BudgetCategory> open onOpenChange={(o) => !o && setOpenCat(null)} value={cat} startInEdit title={`${cat.name} 예산`} view={null}
          description={`절약형 ${fmtWon(cat.saving)} · 기존 ${fmtWon(cat.base)}`}
          edit={(d, set, valid) => <>
            <MoneyInput label="이 대분류 예산" value={d.adjusted} onChange={(v) => set((x) => ({ ...x, adjusted: v }))} onValidity={valid('adj')} />
            <div className="flex flex-wrap gap-2">
              {[['절약형으로', cat.saving], ['기존으로', cat.base]].filter(([, v]) => !isBlank(v)).map(([l, v]) => (
                <Button key={l as string} type="button" variant="outline" size="sm" onClick={() => set((x) => ({ ...x, adjusted: v as Num }))}>{l} {fmtWon(v as Num)}</Button>
              ))}
            </div>
            <TextInput label="메모" max={200} value={d.notes} onChange={(v) => set((x) => ({ ...x, notes: v }))} />
          </>}
          onSave={(d) => { update((x) => { const c = x.budget.categories.find((k) => k.id === d.id); if (c) { c.adjusted = d.adjusted; c.notes = d.notes } }); toast('저장했어요') }} />
      )}

      <EntitySheet<BudgetData> open={editTarget} onOpenChange={setEditTarget} value={b} startInEdit title="결혼 비용 목표" view={null}
        description={t.hasTarget ? `결혼 비용(보증금 제외) ${fmtWon(weddingExpected)} · 목표보다 ${overTarget > 0 ? `${fmtWon(overTarget)} 넘어요` : `${fmtWon(-overTarget)} 남아요`}` : `결혼 비용(보증금 제외) ${fmtWon(weddingExpected)}`}
        edit={(d, set, valid) => <>
          <MoneyInput label="전체 목표 예산" value={d.targetTotal} onChange={(v) => set((x) => ({ ...x, targetTotal: v }))} onValidity={valid('t')} />
          {b.benchmarks.length > 0 && <div className="grid gap-2">
            <div className="text-sm font-semibold text-muted-foreground">예산 운영 기준에서 고르기</div>
            {b.benchmarks.map((x) => (
              <button key={x.label} type="button" onClick={() => set((y) => ({ ...y, targetTotal: x.amount }))}
                className={cn('flex min-h-12 items-center justify-between rounded-xl border px-4 text-left', Number(d.targetTotal) === x.amount && 'border-primary bg-accent')}>
                <span className="font-semibold">{x.label}</span><b className="num">{fmtWon(x.amount)}</b>
              </button>
            ))}
          </div>}
        </>}
        onSave={(d) => { update((x) => { x.budget.targetTotal = d.targetTotal }); toast('저장했어요') }} />

  </>
}

function differenceText(amount: number | null) {
  if (amount === null) return '목표 설정'
  if (!amount) return '목표와 같아요'
  return fmtWon(Math.abs(amount)) + (amount > 0 ? ' 초과' : ' 여유')
}

type SummaryProps = Pick<ViewProps, 'data'> & { s: MoneySummary }

export function BudgetLine({ data, s, onOpen }: SummaryProps & { onOpen: () => void }) {
  const t = expenseReview(data.budget)
  const metrics = [
    ['목표 예산', fmtWon(data.budget.targetTotal)],
    ['목표 대비', differenceText(t.difference)],
    ['현재 현금', fmtWon(total(s.cash))],
    ['저축·축의금 반영 후 부족액', fmtWon(s.flow.finalShortfall)],
  ]
  return <button type="button" onClick={onOpen} className="flex flex-col gap-3 border-t bg-muted/20 px-4 py-3 text-left hover:bg-muted/50 @min-[690px]:flex-row @min-[690px]:items-center @min-[860px]:px-5">
    <span className="grid flex-1 gap-x-3 gap-y-1.5 @min-[690px]:grid-cols-[1fr_1fr_1fr_1.35fr]">
      {metrics.map(([label, value]) => <span key={label} className="flex flex-wrap items-baseline justify-between gap-x-1 @min-[690px]:grid @min-[690px]:gap-y-1">
        <span className="text-[13px] text-muted-foreground">{label}</span>
        <b className="num text-sm font-semibold">{value}</b>
      </span>)}
    </span>
    <span className="self-end whitespace-nowrap text-sm font-semibold text-primary @min-[690px]:self-center">예산 비교 ›</span>
  </button>
}

export function BudgetReview({ data, update, toast, s, openFlow }: ViewProps & SummaryProps & { openFlow: () => void }) {
  const [openCat, setOpenCat] = useState<string | null>(null)
  const [editTarget, setEditTarget] = useState(false)
  const t = expenseReview(data.budget)
  const today = todayStr()
  const month = monthOf(today)
  const savings = savingsSummary(data.finance, month)
  const extra = extraSaving(savings, month, s.flow.finalShortfall)
  const debt = remainingDebt(data.budget, data.finance, today)
  const available = s.flow.ownFunds + s.flow.creditLimit
  const margin = available - s.flow.totalOutflow
  const facts = [
    ['계약 금액', fmtWon(t.contract)], ['결제 완료', fmtWon(t.paid)], ['남은 결제', fmtWon(t.remaining)],
    ['현재 현금', fmtWon(total(s.cash))], ['저축 실적 / 계획', fmtWon(savings.actualTotal) + ' / ' + fmtWon(savings.plannedTotal)],
    ['예상 축의금', fmtWon(s.giftExpected)], ['대출·할부 잔액', fmtWon(debt.total)], ['대출·할부 한도', fmtWon(s.flow.creditLimit)],
    ['최대 가용 자금', fmtWon(available)], [margin >= 0 ? '한도 포함 여유액' : '한도 초과액', fmtWon(Math.abs(margin))],
  ]
  return <>
    <Card className="gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">결혼 비용 예상 {fmtWon(t.expected)}</h3>
          <p className="num text-sm text-muted-foreground">목표 {fmtWon(data.budget.targetTotal)} · {differenceText(t.difference)}</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setEditTarget(true)}>목표 수정</Button>
      </div>
      <dl className="grid gap-3 border-y py-4 sm:grid-cols-2">
        {facts.map(([name,value]) => <div key={name} className="flex flex-wrap justify-between gap-x-2 text-sm">
          <dt className="text-muted-foreground">{name}</dt><dd className="num font-semibold">{value}</dd>
        </div>)}
      </dl>
      <GuestImpact impact={guestImpact(data)} />
      <div className="grid gap-1 text-sm">
        <h3 className="text-base font-semibold">저축과 축의금 반영 후 부족액 {fmtWon(s.flow.finalShortfall)}</h3>
        {extra !== null && extra > 0 && <p>대출 없이 충당하려면 두 사람 합산 매달 {fmtWon(extra)} 추가 저축</p>}
        {s.flow.payoffMonth && <p>현재 상환 계획 기준 {monthText(s.flow.payoffMonth)} 상환 완료 예상</p>}
        {data.budget.separateDeposit && <p className="text-muted-foreground">전세보증금과 전세대출 원금은 제외했어요.</p>}
      </div>
      <Button variant="outline" onClick={openFlow}>월별 흐름 · 대출 · 시뮬레이션</Button>
    </Card>
    <section>
      <h3 className="font-semibold">대분류별 예산</h3>
      <p className="mb-3 text-sm text-muted-foreground">절약형 {fmtWon(t.saving)} · 기존 {fmtWon(t.base)} · 조정 {fmtWon(t.adjusted)}</p>
      {t.hasTarget && t.unallocated !== 0 && <p className="mb-3 text-sm font-medium">목표 대비 {t.unallocated > 0 ? '미배분' : '초과 배분'} {fmtWon(Math.abs(t.unallocated))}</p>}
      <Card className="gap-0 divide-y overflow-hidden p-0">
        {t.categories.filter(c => c.items.length || c.hasAdjusted || c.saving || c.base).map(c => {
          const share = t.shares.find(x => x.id === c.category.id)?.pct ?? 0
          return <button key={c.category.id} type="button" onClick={() => setOpenCat(c.category.id)} className="grid gap-1.5 p-4 text-left text-sm hover:bg-muted/40">
            <span className="flex flex-wrap justify-between gap-x-2 font-semibold"><span>{c.category.name} · {share}%</span><span className="num">예상 {fmtWon(c.expected)}</span></span>
            <span className="h-1 overflow-hidden rounded-full bg-muted"><span className="block h-full bg-primary" style={{ width: share + '%' }} /></span>
            <span className="num text-muted-foreground">절약형 {fmtWon(c.category.saving)} · 기존 {fmtWon(c.category.base)}</span>
            <span className="flex flex-wrap justify-between gap-x-2 font-medium text-primary"><span>조정 {fmtWon(c.category.adjusted)} ›</span>
              {c.hasAdjusted && <span className={c.over > 0 ? 'text-warning' : ''}>{differenceText(c.over)}</span>}
            </span>
          </button>
        })}
      </Card>
    </section>
    <BudgetEditors {...{ data, update, toast, openCat, setOpenCat, editTarget, setEditTarget }} />
  </>
}
