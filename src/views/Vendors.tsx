import { Check, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { DetailList, EntitySheet, ListRow } from '../components/EntitySheet'
import { DateInput, MoneyInput, SelectBox, TextInput } from '../components/form'
import { Pill } from '../components/status'
import { formatKoDate } from '../lib/dates'
import { itemAmounts } from '../lib/finance/budget'
import { VENDOR_CATEGORIES, VENDOR_STATUSES } from '../lib/defaults'
import { uid } from '../lib/format'
import { fmtWon, isBlank } from '../lib/money'
import { checkText } from '../lib/validate'
import { editVendorChecks, newVendorChecklist, vendorCheckProgress, vendorChecks } from '../lib/vendorChecks'
import { Checklist } from '../components/Checklist'
import { cn } from '@/lib/utils'
import type { BudgetItem, Num, Vendor } from '../lib/types'
import { Card } from '@/components/ui/card'
import { AddRow, OpenRow, SectionHead } from '../components/AreaSections'
import type { ViewProps } from './types'

/** 진행 상태 쉬운 말(저장 값은 그대로): 미문의 → 연락 전, 견적 수령 → 비용 받음 */
const VENDOR_STATUS_LABEL: Record<string, string> = { 미문의: '연락 전', '견적 수령': '비용 받음' }
const isUrl = (s: string) => /^https?:\/\//.test(s.trim())
const blankVendor = (): Vendor => ({ id: '', category: VENDOR_CATEGORIES[0], name: '', contact: '', quote: '', deposit: '', balance: '', due: '', status: '문의 중', notes: '' })

export function Vendors({ data, update, toast, openItem }: ViewProps & { openItem: (id: string) => void }) {
  const [open, setOpen] = useState<Vendor | null>(null)
  const linked = (id: string) => data.budget.items.filter((i) => i.vendorId === id)
  // 열린 동안에도 최신 데이터로 보이게
  const cur = open && open.id ? (data.vendors.find((v) => v.id === open.id) ?? open) : open

  return (
    <>
      {/* 업체 한 줄씩: 분류 · 이름 / 상태 글씨 · 금액. 누르면 업체 시트 */}
      <Card className="gap-0 p-4 sm:px-5">
        <SectionHead title={<>업체 <span className="num text-sm font-normal text-muted-foreground">{data.vendors.length}곳</span></>} />
        <div className="divide-y">
          {data.vendors.map((x) => {
            const items = linked(x.id)
            const amount = !isBlank(x.quote) ? Number(x.quote) : items.reduce((t, i) => t + itemAmounts(i).base, 0)
            const c = vendorCheckProgress(x, data)
            return <OpenRow key={x.id} data-vendor={x.id} title={<>{x.category} <span className="font-normal text-muted-foreground">· {x.name || '이름 없음'}</span></>}
              value={amount ? fmtWon(amount) : undefined}
              sub={<span className="inline-flex items-center gap-1.5">{vendorState(x, items)}{c.total > 0 && (
                <span data-badge="vendor-check" className={cn('num inline-flex h-5 items-center rounded px-1.5 text-[12px] leading-none font-semibold', c.done === c.total ? 'bg-success-soft text-success' : 'bg-muted text-muted-foreground')}>
                  {c.done === c.total ? '확인 완료' : `확인 ${c.done}/${c.total}`}
                </span>
              )}</span>}
              onClick={() => setOpen(x)} />
          })}
          {data.vendors.length === 0 && <p className="py-3 text-[15px] text-muted-foreground">아직 없어요</p>}
        </div>
        <AddRow label="업체 추가" onClick={() => setOpen(blankVendor())} />
      </Card>

      {open && cur && (
        <EntitySheet<Vendor>
          open onOpenChange={(o) => !o && setOpen(null)} value={cur} startInEdit={!cur.id}
          title={cur.id ? `${cur.category} · ${cur.name}` : '업체 추가'}
          badges={cur.id ? <VendorStatus v={cur} items={linked(cur.id)} /> : undefined}
          view={<>
            {/* 연결된 지출 항목이 있으면 비어 있는 예전 칸(비용·계약금·잔금·지급일)은 숨긴다 (B6) */}
            <DetailList rows={([
              ['분류', cur.category],
              ['비용', fmtWon(cur.quote), isBlank(cur.quote)],
              ['계약금', isBlank(cur.deposit) ? '' : fmtWon(cur.deposit), isBlank(cur.deposit)],
              ['잔금', isBlank(cur.balance) ? '' : fmtWon(cur.balance), isBlank(cur.balance)],
              ['지급일', cur.due ? formatKoDate(cur.due) : '', !cur.due],
              ['연락처·링크', cur.contact],
              ['메모', cur.notes],
            ] as [string, React.ReactNode, boolean?][]).filter(([, , empty]) => !(empty && linked(cur.id).length > 0)).map(([k, v]) => [k, v] as [string, React.ReactNode])} />
            {isUrl(cur.contact) && <Button asChild variant="outline" className="justify-self-start"><a href={cur.contact} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />링크 열기</a></Button>}
            {linked(cur.id).length > 0 && <p className="-mt-3 text-sm text-muted-foreground">결제 일정은 아래 연결된 지출 항목에서 관리해요.</p>}
            {/* 이 업체의 계약 전 확인(오너 2026-12-14): 체크 · 추가 · 수정 · 삭제. 처음 바꿀 때 틀을 이 업체에 저장 */}
            <div data-vendor-checks="">
              <h4 className="mb-1 flex items-baseline gap-2 text-base font-bold">계약 전 확인 <span className="num text-sm font-normal text-muted-foreground">{vendorCheckProgress(cur, data).done}/{vendorCheckProgress(cur, data).total}</span></h4>
              <Checklist items={vendorChecks(cur, data).map((x) => ({ id: x.id, name: x.text, done: x.done }))} addLabel="항목 추가"
                onToggle={(id, v) => update((d) => editVendorChecks(d, cur.id, (l) => { const x = l.find((k) => k.id === id); if (x) x.done = v }))}
                onSave={(r) => update((d) => editVendorChecks(d, cur.id, (l) => { const x = l.find((k) => k.id === r.id); if (x) x.text = r.name }))}
                onDelete={(id) => update((d) => editVendorChecks(d, cur.id, (l) => { const i = l.findIndex((k) => k.id === id); if (i >= 0) l.splice(i, 1) }))}
                onAdd={(name) => update((d) => editVendorChecks(d, cur.id, (l) => { l.push({ id: uid('vc'), text: name, done: false }) }))} />
            </div>
            <div>
              <h4 className="mb-1 text-base font-bold">연결된 지출 항목</h4>
              {linked(cur.id).length === 0 ? <p className="text-sm text-muted-foreground">연결된 항목이 없어요. 비용 항목 수정의 ‘업체 연결’에서 이 업체를 고르면 여기에 보여요.</p> : (
                <div className="divide-y border-y">
                  {linked(cur.id).map((i) => {
                    const a = itemAmounts(i)
                    return (
                      <ListRow key={i.id} title={i.name}
                        onOpen={() => { setOpen(null); openItem(i.id) }}
                        meta={<span>{a.remaining === 0 && a.paid > 0 ? '결제 끝' : a.paid > 0 ? `쓴 돈 ${fmtWon(a.paid)} · 남은 ${fmtWon(a.remaining)}` : '아직 안 냈어요'}</span>}
                        right={<b>{fmtWon(a.base)}</b>} />
                    )
                  })}
                </div>
              )}
            </div>
          </>}
          validate={(d) => [checkText(d.name, { required: true, max: 40, label: '업체명' }).error].filter((x): x is string => !!x)}
          edit={(d, set, valid) => (
            <>
              <TextInput label="업체명" required max={40} value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectBox label="분류" value={d.category} onChange={(v) => set((x) => ({ ...x, category: v }))} options={VENDOR_CATEGORIES} />
                <SelectBox label="진행 상태" value={d.status} onChange={(v) => set((x) => ({ ...x, status: v }))} options={VENDOR_STATUSES.map((v) => ({ value: v, label: VENDOR_STATUS_LABEL[v] ?? v }))} />
                <MoneyInput label="비용" value={d.quote as Num} onChange={(v) => set((x) => ({ ...x, quote: v }))} onValidity={valid('quote')} />
                {linked(d.id).length > 0 && <p className="text-sm text-muted-foreground sm:col-span-2">계약금·잔금은 참고용이에요. 결제 일정은 연결된 지출 항목에서 관리해요.</p>}
                <MoneyInput label="계약금" value={d.deposit as Num} onChange={(v) => set((x) => ({ ...x, deposit: v }))} onValidity={valid('deposit')} />
                <MoneyInput label="잔금" value={d.balance as Num} onChange={(v) => set((x) => ({ ...x, balance: v }))} onValidity={valid('balance')} />
                <DateInput label="지급일" value={d.due} onChange={(v) => set((x) => ({ ...x, due: v }))} />
              </div>
              <TextInput label="연락처·링크" max={200} value={d.contact} onChange={(v) => set((x) => ({ ...x, contact: v }))} />
              <TextInput label="메모" max={200} value={d.notes} onChange={(v) => set((x) => ({ ...x, notes: v }))} />
            </>
          )}
          onSave={(d) => {
            const clean = { ...d, name: checkText(d.name, { max: 40 }).value }
            if (!d.id) { update((x) => { x.vendors.push({ ...clean, id: uid('d'), checklist: newVendorChecklist(x) }) }); toast('업체를 추가했어요') }
            // 체크리스트는 시트에서 바로 저장되므로 편집 초안의 것으로 덮지 않는다
            else { update((x) => { const i = x.vendors.findIndex((v) => v.id === d.id); if (i >= 0) x.vendors[i] = { ...clean, checklist: x.vendors[i].checklist } }); toast('저장했어요') }
          }}
          onDelete={open.id ? () => { update((x) => { x.vendors = x.vendors.filter((v) => v.id !== open.id) }); toast('삭제했어요') } : undefined}
          deleteConfirm={`‘${open.name}’ 업체를 삭제해요. 예산 항목의 연결은 끊어진 채로 남아요.`}
        />
      )}
    </>
  )
}

/** 업체 상태 쉬운 말: 연결 항목에 계약 금액이 있거나 계약 완료면 '계약함', 다 냈으면 '다 냄', 그 밖은 '알아보는 중' (저장 값은 그대로) */
export function vendorState(v: Vendor, items: BudgetItem[]): string {
  if (items.length && items.every((i) => { const a = itemAmounts(i); return a.base > 0 && a.paid >= a.base })) return '다 냄'
  if (items.some((i) => !isBlank(i.contract)) || /계약/.test(v.status)) return '계약함'
  return '알아보는 중'
}

/** 업체 상태 칩 (업체 시트 머리) */
function VendorStatus({ v, items }: { v: Vendor; items: BudgetItem[] }) {
  const st = vendorState(v, items)
  return <Pill tone={st === '알아보는 중' ? 'neutral' : 'success'} icon={st === '알아보는 중' ? undefined : Check}>{st}</Pill>
}
