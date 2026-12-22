import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { BudgetEditors } from './BudgetReview'
import { Callout } from '../components/common'
import { DetailList, EntitySheet, ListRow, PanelSheet } from '../components/EntitySheet'
import { MemoInput, IntInput, MoneyInput, SelectBox, TextInput } from '../components/form'
import { ItemSheet } from '../components/ItemSheet'
import { StatusPill, statusText } from '../components/status'
import { STATUSES } from '../lib/defaults'
import { itemAmounts } from '../lib/finance/budget'
import { sum, uid } from '../lib/format'
import { fmtWon, isBlank } from '../lib/money'
import { guestExtra } from '../lib/guests'
import { checkText } from '../lib/validate'
import type { BudgetItem, Num, VenueItem } from '../lib/types'
import { AreaCost, OpenRow, TaskList } from '../components/AreaSections'
import { Vendors } from './Vendors'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { ViewProps } from './types'

/** 예식장 계약서에서 확인할 것 (예전 대시보드 목록) */
const CONTRACT_CHECKS = [
  ['본식 촬영 800,000원', '예식장 합계에 포함되는지 확인'],
  ['우천 대책', '캐노피·몽골텐트 수량과 설치비 확인'],
  ['식사 150명', '보증 인원·음료 포함 여부 확인'],
  ['전세', '보증금·대출은 신혼집 준비에서 관리'],
]


const blankVenue = (): VenueItem => ({ id: '', name: '', unit: '', qty: '', amount: '', status: '미확인', notes: '' })

/** 결혼식 준비: 탭 할 일(일정 한 목록 + 기간·중요만) | 비용(대분류 줄 → 시트) | 업체(업체마다 계약 전 확인은 업체 시트 안) */
export function Wedding({ data, update, toast, openSeed, tab, setTab, tool, clearTool }: ViewProps & { openSeed: () => void; tab: string; setTab: (t: string) => void; tool?: string | null; clearTool?: () => void }) {
  const [openItem, setOpenItem] = useState<{ id: string; draft?: BudgetItem } | null>(null)
  const [openCat, setOpenCat] = useState<string | null>(null)
  const [openVenue, setOpenVenue] = useState<VenueItem | null>(null)
  // 화면 ⋯ → 결혼 비용 목표
  const editTarget = tool === 'target'
  const setEditTarget = (o: boolean) => { if (!o) clearTool?.() }
  const b = data.budget
  const noAmounts = isBlank(b.targetTotal) && b.categories.every((c) => isBlank(c.saving) && isBlank(c.adjusted))
  const venueSum = sum(data.venue, (x) => x.amount)
  const venueItem = b.items.find((i) => i.id === 'i-venue')
  const [venueList, setVenueList] = useState(false)
  const [editGuests, setEditGuests] = useState(false)
  const gx = guestExtra(data)
  const item = openItem ? (openItem.draft ?? b.items.find((i) => i.id === openItem.id)) : undefined
  const venueCur = openVenue && openVenue.id ? (data.venue.find((v) => v.id === openVenue.id) ?? openVenue) : openVenue

  const saveItem = (it: BudgetItem) => {
    update((d) => {
      const i = d.budget.items.findIndex((x) => x.id === it.id)
      if (i >= 0) d.budget.items[i] = it
      else d.budget.items.push({ ...it, id: uid('i'), order: Math.max(0, ...d.budget.items.map((x) => x.order)) + 1 })
    })
    toast('저장했어요')
  }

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
        </TabsContent>
        <TabsContent value="cost">
          {/* 예식장 계약서 세부는 합계에 들어가지 않는 내역이라 펼친 목록이 아니라 예식장 항목 시트 안에(두 번 센 것처럼 보이지 않게) */}
          <AreaCost data={data} update={update} toast={toast} area="wedding" onEditBudget={setOpenCat}
            itemExtra={(id, close) => id === 'i-venue' ? <div data-venue-detail="" className="border-y"><OpenRow title={`계약서 세부 ${data.venue.length}개`} sub="본식 금액의 내역" value={fmtWon(venueSum)} onClick={() => { close(); setVenueList(true) }} /></div> : null} />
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

      <BudgetEditors data={data} update={update} toast={toast} openCat={openCat} setOpenCat={setOpenCat} editTarget={editTarget} setEditTarget={setEditTarget} />

      <EntitySheet<{ guests: number | ''; contract: number | '' }> asDialog open={editGuests} onOpenChange={setEditGuests} startInEdit view={null} title="하객 수 · 계약 인원"
        description="하객 수는 축의금 예상 인원과 같아요. 계약 인원보다 많으면 그만큼 ‘하객 추가분’을 따로 계산해요(계약서 금액은 그대로)."
        value={{ guests: data.finance.gift.guests, contract: b.venueGuests ?? '' }}
        edit={(d, set, valid) => <div className="grid gap-4 sm:grid-cols-2">
          <IntInput label="하객 수" unit="명" min={0} max={2000} value={d.guests} onChange={(v) => set((x) => ({ ...x, guests: v }))} onValidity={valid('g')} />
          <IntInput label="예식장 계약 인원" unit="명" min={0} max={2000} value={d.contract} onChange={(v) => set((x) => ({ ...x, contract: v }))} onValidity={valid('c')} />
        </div>}
        onSave={(d) => { update((x) => { x.finance.gift.guests = d.guests; x.budget.venueGuests = d.contract }); toast('저장했어요') }} />

      {venueCur && (
        <EntitySheet<VenueItem> open onOpenChange={(o) => !o && setOpenVenue(null)} value={venueCur} startInEdit={!venueCur.id}
          title={venueCur.id ? venueCur.name : '계약서 항목 추가'} badges={venueCur.id ? <StatusPill status={venueCur.status} /> : undefined}
          view={<DetailList rows={[['단가', fmtWon(venueCur.unit as Num)], ['수량', venueCur.qty === '' ? '' : `${venueCur.qty}개`], ['금액', isBlank(venueCur.amount) ? '' : fmtWon(venueCur.amount as Num)], ['상태', statusText(venueCur.status)], ['메모', venueCur.notes]]} />}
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
              <SelectBox label="상태" value={d.status} onChange={(v) => set((x) => ({ ...x, status: v }))} options={STATUSES.map((v) => ({ value: v, label: statusText(v) }))} />
              <MemoInput max={100} value={d.notes} onChange={(v) => set((x) => ({ ...x, notes: v }))} />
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
