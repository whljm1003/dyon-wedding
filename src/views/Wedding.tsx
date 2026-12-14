import { AlertTriangle, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Callout, EmptyState } from '../components/common'
import { DetailList, EntitySheet, ListRow, PanelSheet } from '../components/EntitySheet'
import { IntInput, MoneyInput, SelectBox, TextInput } from '../components/form'
import { ItemSheet } from '../components/ItemSheet'
import { Pill, StatusPill } from '../components/status'
import { STATUSES } from '../lib/defaults'
import { budgetTotals, itemAmounts, type CategorySummary } from '../lib/finance/budget'
import { formatKoDate } from '../lib/dates'
import { sum, uid } from '../lib/format'
import { fmtWon, isBlank } from '../lib/money'
import { todayStr } from '../lib/months'
import { HOME_CATEGORY, homeItem } from '../lib/home'
import { guestExtra } from '../lib/guests'
import { checkText } from '../lib/validate'
import type { BudgetCategory, BudgetData, BudgetItem, Num, VenueItem } from '../lib/types'
import { AreaMoney, AreaTasks } from '../components/AreaSections'
import { Vendors } from './Vendors'
import type { ViewProps } from './types'

/** 예식장 계약서에서 확인할 것 (예전 대시보드 목록) */
const CONTRACT_CHECKS = [
  ['본식 촬영 800,000원', '예식장 합계에 포함되는지 확인'],
  ['우천 대책', '캐노피·몽골텐트 수량과 설치비 확인'],
  ['식사 150명', '보증 인원·음료 포함 여부 확인'],
  ['전세', '보증금·대출은 신혼집 준비에서 관리'],
]


const newItem = (categoryId: string): BudgetItem => ({
  id: '', categoryId, name: '', order: 0, target: '', estimate: '', contract: '',
  confirmed: false, undecided: false, coveredByVenue: false, vendorId: '', payments: [], status: '미확인', notes: '',
})
const blankVenue = (): VenueItem => ({ id: '', name: '', unit: '', qty: '', amount: '', status: '미확인', notes: '' })

/** 다음 미결제 결제일 */
function nextDue(i: BudgetItem): string {
  return i.payments.filter((p) => !p.paid && p.dueDate).map((p) => p.dueDate).sort()[0] ?? ''
}

/** 결혼식 준비: 할 일(웨딩) → 드는 돈(결혼식 대분류) → 업체 */
export function Wedding({ data, update, toast, openSeed }: ViewProps & { openSeed: () => void }) {
  const [openItem, setOpenItem] = useState<{ id: string; draft?: BudgetItem } | null>(null)
  const [openCat, setOpenCat] = useState<string | null>(null)
  const [openVenue, setOpenVenue] = useState<VenueItem | null>(null)
  const [editTarget, setEditTarget] = useState(false)
  const b = data.budget
  const t = budgetTotals(b)
  const needsCheck = b.items.filter((i) => i.needsCheck || i.payments.some((p) => p.needsCheck))
  const noAmounts = isBlank(b.targetTotal) && b.categories.every((c) => isBlank(c.saving) && isBlank(c.adjusted))
  const venueSum = sum(data.venue, (x) => x.amount)
  const venueItem = b.items.find((i) => i.id === 'i-venue')
  const [openCatList, setOpenCatList] = useState<string | null>(null)
  const [venueList, setVenueList] = useState(false)
  const [editGuests, setEditGuests] = useState(false)
  const gx = guestExtra(data)
  const item = openItem ? (openItem.draft ?? b.items.find((i) => i.id === openItem.id)) : undefined
  const cat = openCat ? b.categories.find((c) => c.id === openCat) : undefined
  const venueCur = openVenue && openVenue.id ? (data.venue.find((v) => v.id === openVenue.id) ?? openVenue) : openVenue

  const saveItem = (it: BudgetItem) => {
    update((d) => {
      const i = d.budget.items.findIndex((x) => x.id === it.id)
      if (i >= 0) d.budget.items[i] = it
      else d.budget.items.push({ ...it, id: uid('i'), order: Math.max(0, ...d.budget.items.map((x) => x.order)) + 1 })
    })
    toast('저장했어요')
  }

  const house = homeItem(data)
  const houseAmount = house ? itemAmounts(house).effective : 0
  // 목표 예산은 결혼 비용만(신혼집 전세 자기부담 제외)과 비교 — 예전 예산 화면과 같은 기준
  const weddingExpected = t.expected - houseAmount
  const overTarget = t.hasTarget ? weddingExpected - t.targetTotal : 0
  const catCur = openCatList ? t.categories.find((c) => c.category.id === openCatList) : undefined

  return (
    <>
      {noAmounts && (
        <Callout tone="info" action={<Button size="sm" variant="outline" className="bg-card" onClick={openSeed}>초기값 가져오기</Button>}>
          예산 금액이 아직 비어 있어요. 초기값 파일로 한 번에 넣을 수 있어요.
        </Callout>
      )}

      {/* 1. 할 일 (웨딩 분류) */}
      <AreaTasks data={data} update={update} toast={toast} area="wedding" />

      {/* 2. 드는 돈 (결혼식 대분류) + 확인할 항목 · 목표 · 예식장 계약서 세부 */}
      {needsCheck.length > 0 && (
        <button type="button" onClick={() => setOpenItem({ id: needsCheck[0].id })}
          className="flex min-h-12 items-center justify-between gap-2 rounded-xl bg-warning-soft px-4 text-left text-[15px] font-medium text-warning">
          <span className="flex items-center gap-2"><AlertTriangle className="size-4 shrink-0" aria-hidden />확인할 항목 {needsCheck.length}개 · {needsCheck.map((i) => i.name).join(', ')}</span>
          <span className="shrink-0 font-semibold">확인 ›</span>
        </button>
      )}
      <AreaMoney data={data} update={update} toast={toast} area="wedding" onEditCategory={setOpenCatList}
        footer={<div className="mt-2 grid border-t pt-1">
          <button type="button" onClick={() => setVenueList(true)} className="group/cat flex min-h-12 w-full items-center gap-3 text-left">
            <span className="min-w-0 flex-1 text-[15px] text-muted-foreground group-hover/cat:text-primary">예식장 계약서 세부 {data.venue.length}개 <span className="text-[13px]">(본식 금액의 내역)</span></span>
            <span className="num shrink-0 text-[15px] text-muted-foreground">{fmtWon(venueSum)}</span>
            <span className="shrink-0 text-sm font-semibold text-primary">자세히 ›</span>
          </button>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>{t.hasTarget
              ? <>결혼 비용 목표 <span className="num">{fmtWon(t.targetTotal)}</span> · <b className={cn('num', overTarget > 0 ? 'text-warning' : 'text-success')}>{overTarget > 0 ? `${fmtWon(overTarget)} 넘어요` : `${fmtWon(-overTarget)} 남아요`}</b></>
              : '결혼 비용 목표를 정하지 않았어요'}</span>
            <Button variant="ghost" size="sm" className="px-2 text-primary" onClick={() => setEditTarget(true)}>목표 수정</Button>
          </div>
        </div>} />

      {/* 3. 업체 */}
      <Vendors data={data} update={update} toast={toast} openItem={(id) => setOpenItem({ id })} />

      {catCur && (
        <PanelSheet open onOpenChange={(o) => !o && setOpenCatList(null)} title={catCur.category.name}
          description={<>예상 {fmtWon(catCur.expected)}{catCur.hasAdjusted && <> · 예산 {fmtWon(catCur.adjusted)}</>}{catCur.paid > 0 && <> · 쓴 돈 {fmtWon(catCur.paid)}</>}</>}>
          <CategoryItems c={catCur} data={data}
            onEdit={() => setOpenCat(catCur.category.id)}
            onOpen={(it) => setOpenItem({ id: it.id })}
            onAdd={() => setOpenItem({ id: '', draft: newItem(catCur.category.id) })}
            venueNote={catCur.category.id === 'c-ceremony' && venueSum > 0
              ? `예식장 계약서 항목 합계 ${fmtWon(venueSum)}${venueItem && itemAmounts(venueItem).base ? ` · 본식 금액과 차이 ${fmtWon(itemAmounts(venueItem).base - venueSum)}` : ''}`
              : ''} />
        </PanelSheet>
      )}

      <PanelSheet open={venueList} onOpenChange={setVenueList} title="예식장 계약서 세부" description={<>본식 금액의 세부 내역이에요(합계에 따로 더하지 않아요) · 합계 {fmtWon(venueSum)}</>}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/60 px-3 py-2 text-[15px]">
          <span><span className="whitespace-nowrap">하객 <b className="num">{gx.guests}명</b></span> · <span className="whitespace-nowrap">계약 인원 <b className="num">{gx.contract || '—'}명</b></span>{gx.total > 0 && <span className="block text-[13px] text-muted-foreground">{gx.extra}명분은 계약서에 더하지 않고 ‘하객 추가분(계약 외, 예상)’ {fmtWon(gx.total)}으로 따로 잡아요</span>}</span>
          <Button variant="outline" size="sm" className="bg-card" onClick={() => setEditGuests(true)}>인원 수정</Button>
        </div>
        <div className="divide-y">
          {data.venue.map((x) => (
            <ListRow key={x.id} onOpen={() => setOpenVenue(x)} title={x.name}
              meta={<><StatusPill status={x.status} />{!isBlank(x.unit) && !isBlank(x.qty) && <span className="num">{fmtWon(x.unit as Num)} × {x.qty}{!isBlank(x.amount) && ` = ${fmtWon(x.amount as Num)}`}</span>}</>}
              right={<b>{isBlank(x.amount) ? '—' : fmtWon(x.amount as Num)}</b>} />
          ))}
        </div>
        <Button variant="ghost" className="mt-2 justify-self-start px-2 text-primary" onClick={() => setOpenVenue(blankVenue())}><Plus className="size-5" />계약 항목 추가</Button>
        <h4 className="mt-4 text-base font-bold">계약서에서 확인할 것</h4>
        <ul className="mt-1 grid gap-2">
          {CONTRACT_CHECKS.map(([a, b]) => <li key={a} className="rounded-md bg-warning-soft/60 p-3"><div className="font-semibold">{a}</div><div className="text-sm text-muted-foreground">{b}</div></li>)}
        </ul>
      </PanelSheet>

      {item && openItem && (
        <ItemSheet item={item} isNew={!openItem.id} categories={b.categories} vendors={data.vendors} update={update}
          onClose={() => setOpenItem(null)} onSave={saveItem}
          onDelete={openItem.id ? () => { update((d) => { d.budget.items = d.budget.items.filter((x) => x.id !== openItem.id) }); toast('삭제했어요') } : undefined} />
      )}

      {cat && (
        <EntitySheet<BudgetCategory> open onOpenChange={(o) => !o && setOpenCat(null)} value={cat} startInEdit title={`${cat.name} 예산 수정`} view={null}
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

      <EntitySheet<{ guests: number | ''; contract: number | '' }> asDialog open={editGuests} onOpenChange={setEditGuests} startInEdit view={null} title="하객 수 · 계약 인원"
        description="하객 수는 축의금 예상 인원과 같아요. 계약 인원보다 많으면 그만큼 ‘하객 추가분’을 따로 계산해요(계약서 금액은 그대로)."
        value={{ guests: data.finance.gift.guests, contract: b.venueGuests ?? '' }}
        edit={(d, set, valid) => <div className="grid gap-4 sm:grid-cols-2">
          <IntInput label="하객 수" unit="명" min={0} max={2000} value={d.guests} onChange={(v) => set((x) => ({ ...x, guests: v }))} onValidity={valid('g')} />
          <IntInput label="예식장 계약 인원" unit="명" min={0} max={2000} value={d.contract} onChange={(v) => set((x) => ({ ...x, contract: v }))} onValidity={valid('c')} />
        </div>}
        onSave={(d) => { update((x) => { x.finance.gift.guests = d.guests; x.budget.venueGuests = d.contract }); toast('저장했어요') }} />

      <EntitySheet<BudgetData> open={editTarget} onOpenChange={setEditTarget} value={b} startInEdit title="전체 목표 예산 수정" view={null}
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

      {venueCur && (
        <EntitySheet<VenueItem> open onOpenChange={(o) => !o && setOpenVenue(null)} value={venueCur} startInEdit={!venueCur.id}
          title={venueCur.id ? venueCur.name : '계약서 항목 추가'} badges={venueCur.id ? <StatusPill status={venueCur.status} /> : undefined}
          view={<DetailList rows={[['단가', fmtWon(venueCur.unit as Num)], ['수량', venueCur.qty === '' ? '' : `${venueCur.qty}개`], ['금액', isBlank(venueCur.amount) ? '' : fmtWon(venueCur.amount as Num)], ['상태', venueCur.status], ['메모', venueCur.notes]]} />}
          validate={(d) => [checkText(d.name, { required: true, max: 40, label: '항목명' }).error].filter((x): x is string => !!x)}
          edit={(d, set, valid) => {
            // 단가 × 수량 = 금액 자동 계산 (기존 동작 유지)
            const calc = (x: VenueItem) => (x.unit !== '' && x.qty !== '' ? { ...x, amount: Number(x.unit) * Number(x.qty) } : x)
            return <>
              <TextInput label="항목명" required max={40} value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
              <div className="grid gap-4 sm:grid-cols-3">
                <MoneyInput label="단가" value={d.unit as Num} onChange={(v) => set((x) => calc({ ...x, unit: v }))} onValidity={valid('u')} />
                <IntInput label="수량" unit="개" value={d.qty as number | ''} onChange={(v) => set((x) => calc({ ...x, qty: v }))} />
                <MoneyInput label="금액" value={d.amount as Num} onChange={(v) => set((x) => ({ ...x, amount: v }))} onValidity={valid('a')} />
              </div>
              <SelectBox label="상태" value={d.status} onChange={(v) => set((x) => ({ ...x, status: v }))} options={STATUSES} />
              <TextInput label="메모" max={100} value={d.notes} onChange={(v) => set((x) => ({ ...x, notes: v }))} />
            </>
          }}
          onSave={(d) => {
            const clean = { ...d, name: checkText(d.name, { max: 40 }).value }
            if (!d.id) { update((x) => { x.venue.push({ ...clean, id: uid('v') }) }); toast('계약서 항목을 추가했어요') }
            else { update((x) => { const i = x.venue.findIndex((v) => v.id === d.id); if (i >= 0) x.venue[i] = clean }); toast('저장했어요') }
          }}
          onDelete={venueCur.id ? () => { update((x) => { x.venue = x.venue.filter((v) => v.id !== venueCur.id) }); toast('삭제했어요') } : undefined}
          deleteConfirm={`‘${venueCur.name}’ 계약서 항목을 삭제해요.`} />
      )}
    </>
  )
}

function CategoryItems({ c, data, onEdit, onOpen, onAdd, venueNote }: {
  c: CategorySummary; data: ViewProps['data']; onEdit: () => void; onOpen: (item: BudgetItem) => void; onAdd: () => void; venueNote: string
}) {
  const today = todayStr()
  const isHome = c.category.id === HOME_CATEGORY
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">항목을 누르면 상세와 결제 일정이 열려요.</span>
        {!isHome && <Button variant="outline" size="sm" onClick={onEdit}><Pencil className="size-4" />예산 수정</Button>}
      </div>
      {isHome && <p className="text-sm text-muted-foreground">전세보증금 중 대출이 아닌 부분이에요. 금액·날짜는 신혼집 준비에서 바꿔요.</p>}
      {venueNote && <p className="text-sm text-muted-foreground">{venueNote}</p>}
      {c.category.detailLater && <p className="text-sm text-muted-foreground">세부 항목은 나중에 정해요. 지금은 대분류 전체 예산만 관리해요.</p>}
      <div className="divide-y">
        {c.items.map((i) => {
          const a = itemAmounts(i)
          const shown = !isBlank(i.contract) ? i.contract : !isBlank(i.estimate) ? i.estimate : i.target
          const check = i.needsCheck || i.payments.some((p) => p.needsCheck)
          const nd = nextDue(i)
          return (
            <ListRow key={i.id} onOpen={() => onOpen(i)} title={i.name} dim={a.excluded}
              meta={<>
                {!isBlank(i.contract) && <Pill tone="success">계약</Pill>}
                {i.undecided && <Pill tone="neutral">할지 미정</Pill>}
                {a.excluded && <Pill tone="neutral">본식 포함</Pill>}
                {check && <Pill tone="warning" icon={AlertTriangle}>확인 필요</Pill>}
                {i.linked === 'guestExtra' && <><Pill tone="warning">계약 전 예상</Pill><span>예식장과 확정 필요</span>
                  {guestExtra(data).lines.map((l) => <span key={l.name} className="block w-full">{l.name} {fmtWon(l.unit)} × {l.qty} = {fmtWon(l.amount)}</span>)}</>}
                {nd && <span className={cn(nd < today && 'font-semibold text-destructive')}>다음 결제 {formatKoDate(nd, { year: false, weekday: false })}</span>}
                {!nd && a.paid > 0 && a.remaining === 0 && <Pill tone="success">결제 끝</Pill>}
              </>}
              right={<><b className="text-base">{fmtWon(shown)}</b>{a.remaining > 0 && a.paid > 0 && <div className="num text-[13px] text-muted-foreground">남은 {fmtWon(a.remaining)}</div>}</>} />
          )
        })}
        {c.items.length === 0 && <EmptyState title="항목이 없어요">아래 버튼으로 추가하세요.</EmptyState>}
      </div>
      {!isHome && <Button variant="ghost" className="justify-self-start px-2 text-primary" onClick={onAdd}><Plus className="size-5" />항목 추가</Button>}
      {data.budget.items.length === 0 && null}
    </div>
  )
}
