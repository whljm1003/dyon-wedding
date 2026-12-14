import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Callout } from '../components/common'
import { DetailList, EntitySheet, ListRow, PanelSheet } from '../components/EntitySheet'
import { IntInput, MoneyInput, SelectBox, TextInput } from '../components/form'
import { ItemSheet } from '../components/ItemSheet'
import { StatusPill } from '../components/status'
import { STATUSES } from '../lib/defaults'
import { budgetTotals, itemAmounts } from '../lib/finance/budget'
import { sum, uid } from '../lib/format'
import { fmtWon, isBlank } from '../lib/money'
import { homeItem } from '../lib/home'
import { guestExtra } from '../lib/guests'
import { checkText } from '../lib/validate'
import type { BudgetCategory, BudgetData, BudgetItem, Num, VenueItem } from '../lib/types'
import { AreaCost, ChecklistGroups, OpenRow, TaskList } from '../components/AreaSections'
import { Vendors } from './Vendors'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Checklist } from '../components/Checklist'
import type { ViewProps } from './types'

/** 예식장 계약서에서 확인할 것 (예전 대시보드 목록) */
const CONTRACT_CHECKS = [
  ['본식 촬영 800,000원', '예식장 합계에 포함되는지 확인'],
  ['우천 대책', '캐노피·몽골텐트 수량과 설치비 확인'],
  ['식사 150명', '보증 인원·음료 포함 여부 확인'],
  ['전세', '보증금·대출은 신혼집 준비에서 관리'],
]


const blankVenue = (): VenueItem => ({ id: '', name: '', unit: '', qty: '', amount: '', status: '미확인', notes: '' })

/** 결혼식 준비: 탭 할 일(일정 한 목록 + 업체 계약 전 확인) | 비용(대분류 줄 → 시트) | 업체 */
export function Wedding({ data, update, toast, openSeed, tab, setTab, tool, clearTool }: ViewProps & { openSeed: () => void; tab: string; setTab: (t: string) => void; tool?: string | null; clearTool?: () => void }) {
  const [openItem, setOpenItem] = useState<{ id: string; draft?: BudgetItem } | null>(null)
  const [openCat, setOpenCat] = useState<string | null>(null)
  const [openVenue, setOpenVenue] = useState<VenueItem | null>(null)
  // 화면 ⋯ → 결혼 비용 목표
  const editTarget = tool === 'target'
  const setEditTarget = (o: boolean) => { if (!o) clearTool?.() }
  const b = data.budget
  const t = budgetTotals(b)
  const noAmounts = isBlank(b.targetTotal) && b.categories.every((c) => isBlank(c.saving) && isBlank(c.adjusted))
  const venueSum = sum(data.venue, (x) => x.amount)
  const venueItem = b.items.find((i) => i.id === 'i-venue')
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

  return (
    <>
      {noAmounts && (
        <Callout tone="info" action={<Button size="sm" variant="outline" className="bg-card" onClick={openSeed}>초기값 가져오기</Button>}>
          예산 금액이 아직 비어 있어요. 초기값 파일로 한 번에 넣을 수 있어요.
        </Callout>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="결혼식 준비">
          <TabsTrigger value="todo">할 일</TabsTrigger>
          <TabsTrigger value="cost">비용</TabsTrigger>
          <TabsTrigger value="vendors">업체</TabsTrigger>
        </TabsList>
        <TabsContent value="todo">
          <TaskList data={data} update={update} toast={toast} area="wedding" />
          <ChecklistGroups groups={[{
            key: 'vendor-checks', name: '업체 계약 전 확인', done: data.checks.filter((_, i) => data.checkDone[i]).length, total: data.checks.length,
            content: <Checklist items={data.checks.map((name, i) => ({ id: String(i), name, done: !!data.checkDone[i] }))} addLabel="확인할 것 추가"
              onToggle={(id, v) => update((d) => { d.checkDone[Number(id)] = v })}
              onSave={(r) => update((d) => { d.checks[Number(r.id)] = r.name })}
              onDelete={(id) => update((d) => { d.checks.splice(Number(id), 1); d.checkDone.splice(Number(id), 1) })}
              onAdd={(name) => update((d) => { d.checks.push(name); d.checkDone[d.checks.length - 1] = false })} />,
          }]} />
        </TabsContent>
        <TabsContent value="cost">
          <AreaCost data={data} update={update} toast={toast} area="wedding" onEditBudget={setOpenCat}
            categoryExtra={(id) => id === 'c-ceremony' ? <div className="border-t"><OpenRow title={`예식장 계약서 세부 ${data.venue.length}개`} value={fmtWon(venueSum)} onClick={() => setVenueList(true)} /></div> : null} />
        </TabsContent>
        <TabsContent value="vendors">
          <Vendors data={data} update={update} toast={toast} openItem={(id) => setOpenItem({ id })} />
        </TabsContent>
      </Tabs>

      <PanelSheet open={venueList} onOpenChange={setVenueList} title="예식장 계약서 세부" description={<>합계 {fmtWon(venueSum)}{venueItem && itemAmounts(venueItem).base ? <> · 본식 금액과 차이 {fmtWon(itemAmounts(venueItem).base - venueSum)}</> : null}</>}>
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

      <EntitySheet<{ guests: number | ''; contract: number | '' }> asDialog open={editGuests} onOpenChange={setEditGuests} startInEdit view={null} title="하객 수 · 계약 인원"
        description="하객 수는 축의금 예상 인원과 같아요. 계약 인원보다 많으면 그만큼 ‘하객 추가분’을 따로 계산해요(계약서 금액은 그대로)."
        value={{ guests: data.finance.gift.guests, contract: b.venueGuests ?? '' }}
        edit={(d, set, valid) => <div className="grid gap-4 sm:grid-cols-2">
          <IntInput label="하객 수" unit="명" min={0} max={2000} value={d.guests} onChange={(v) => set((x) => ({ ...x, guests: v }))} onValidity={valid('g')} />
          <IntInput label="예식장 계약 인원" unit="명" min={0} max={2000} value={d.contract} onChange={(v) => set((x) => ({ ...x, contract: v }))} onValidity={valid('c')} />
        </div>}
        onSave={(d) => { update((x) => { x.finance.gift.guests = d.guests; x.budget.venueGuests = d.contract }); toast('저장했어요') }} />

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
