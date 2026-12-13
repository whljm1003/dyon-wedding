import { LINK_LABELS as L } from '../lib/labels'
import { Check, ExternalLink, Plus, Store } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { EmptyState, Section, ShowMore } from '../components/common'
import { DetailList, EntitySheet, ListRow } from '../components/EntitySheet'
import { DateInput, MoneyInput, SelectBox, TextInput } from '../components/form'
import { Pill, StatusPill } from '../components/status'
import { formatKoDate } from '../lib/dates'
import { itemAmounts } from '../lib/finance/budget'
import { VENDOR_CATEGORIES, VENDOR_STATUSES } from '../lib/defaults'
import { uid } from '../lib/format'
import { fmtWon, isBlank } from '../lib/money'
import { checkText } from '../lib/validate'
import type { BudgetItem, Num, Vendor } from '../lib/types'
import type { ViewProps } from './types'

const isUrl = (s: string) => /^https?:\/\//.test(s.trim())
const blankVendor = (): Vendor => ({ id: '', category: VENDOR_CATEGORIES[0], name: '', contact: '', quote: '', deposit: '', balance: '', due: '', status: '문의 중', notes: '' })

export function Vendors({ data, update, toast, openItem }: ViewProps & { openItem: (id: string) => void }) {
  const [open, setOpen] = useState<Vendor | null>(null)
  const linked = (id: string) => data.budget.items.filter((i) => i.vendorId === id)
  // 열린 동안에도 최신 데이터로 보이게
  const cur = open && open.id ? (data.vendors.find((v) => v.id === open.id) ?? open) : open

  return (
    <>
      <Section title="업체 목록" description={`${data.vendors.length}곳 · 눌러서 보고 수정해요`} info={`결제 일정은 ${L.wedding}에서 예산 항목에 업체를 연결해 관리해요.`}
        actions={<Button size="sm" onClick={() => setOpen(blankVendor())}><Plus className="size-4" />업체 추가</Button>}>
        {data.vendors.length === 0 ? <EmptyState icon={Store} title="등록된 업체가 없어요">‘업체 추가’로 시작하세요.</EmptyState> : (
          <ShowMore items={data.vendors} limit={8} noun="업체" render={(x) => {
            // 제목은 무슨 업체인지(분류), 그 아래 업체 이름·상태, 오른쪽 금액(견적, 없으면 연결된 지출 항목 합계)
            const items = linked(x.id)
            const linkedSum = items.reduce((s, i) => s + itemAmounts(i).base, 0)
            return (
              <ListRow key={x.id} onOpen={() => setOpen(x)} title={x.category}
                meta={<><span className="text-foreground/80">{x.name || '이름 없음'}</span><VendorStatus v={x} items={items} />{x.due && <span className="keep">지급 {formatKoDate(x.due, { year: false })}</span>}</>}
                right={!isBlank(x.quote) ? <><div className="text-[13px] text-muted-foreground">견적</div><b>{fmtWon(x.quote)}</b></>
                  : linkedSum ? <><div className="text-[13px] text-muted-foreground">지출 항목</div><b>{fmtWon(linkedSum)}</b></> : undefined} />
            )
          }} />
        )}
      </Section>
      <Section title="업체 계약 전 확인" description={`${data.checkDone.filter(Boolean).length} / ${data.checks.length} 확인`}>
        <div className="divide-y">
          {data.checks.map((x, i) => (
            <label key={i} className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
              <Checkbox className="size-6" checked={!!data.checkDone[i]} onCheckedChange={(c) => update((d) => { d.checkDone[i] = !!c })} />
              <span className={cn('font-medium', data.checkDone[i] && 'text-muted-foreground line-through')}>{x}</span>
            </label>
          ))}
        </div>
      </Section>

      {open && cur && (
        <EntitySheet<Vendor>
          open onOpenChange={(o) => !o && setOpen(null)} value={cur} startInEdit={!cur.id}
          title={cur.id ? `${cur.category} · ${cur.name}` : '업체 추가'}
          badges={cur.id ? <VendorStatus v={cur} items={linked(cur.id)} /> : undefined}
          view={<>
            {/* 연결된 지출 항목이 있으면 비어 있는 예전 칸(견적·계약금·잔금·지급일)은 숨긴다 (B6) */}
            <DetailList rows={([
              ['분류', cur.category],
              ['견적', fmtWon(cur.quote), isBlank(cur.quote)],
              ['계약금', isBlank(cur.deposit) ? '' : fmtWon(cur.deposit), isBlank(cur.deposit)],
              ['잔금', isBlank(cur.balance) ? '' : fmtWon(cur.balance), isBlank(cur.balance)],
              ['지급일', cur.due ? formatKoDate(cur.due) : '', !cur.due],
              ['연락처·링크', cur.contact],
              ['메모', cur.notes],
            ] as [string, React.ReactNode, boolean?][]).filter(([, , empty]) => !(empty && linked(cur.id).length > 0)).map(([k, v]) => [k, v] as [string, React.ReactNode])} />
            {isUrl(cur.contact) && <Button asChild variant="outline" className="justify-self-start"><a href={cur.contact} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />링크 열기</a></Button>}
            {linked(cur.id).length > 0 && <p className="-mt-3 text-sm text-muted-foreground">결제 일정은 아래 연결된 지출 항목에서 관리해요.</p>}
            <div>
              <h4 className="mb-1 text-base font-bold">연결된 지출 항목</h4>
              {linked(cur.id).length === 0 ? <p className="text-sm text-muted-foreground">연결된 항목이 없어요. 지출 항목 편집의 ‘업체 연결’에서 이 업체를 고르면 여기에 보여요.</p> : (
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
                <SelectBox label="진행 상태" value={d.status} onChange={(v) => set((x) => ({ ...x, status: v }))} options={VENDOR_STATUSES} />
                <MoneyInput label="견적" value={d.quote as Num} onChange={(v) => set((x) => ({ ...x, quote: v }))} onValidity={valid('quote')} />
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
            if (!d.id) { update((x) => { x.vendors.push({ ...clean, id: uid('d') }) }); toast('업체를 추가했어요') }
            else { update((x) => { const i = x.vendors.findIndex((v) => v.id === d.id); if (i >= 0) x.vendors[i] = clean }); toast('저장했어요') }
          }}
          onDelete={open.id ? () => { update((x) => { x.vendors = x.vendors.filter((v) => v.id !== open.id) }); toast('삭제했어요') } : undefined}
          deleteConfirm={`‘${open.name}’ 업체를 삭제해요. 예산 항목의 연결은 끊어진 채로 남아요.`}
        />
      )}
    </>
  )
}

/** 업체 상태 칩: 연결된 지출 항목 중 계약이 있으면 '계약'(저장된 상태값은 그대로), 아니면 저장된 상태 (B6) */
function VendorStatus({ v, items }: { v: Vendor; items: BudgetItem[] }) {
  return items.some((i) => !isBlank(i.contract)) ? <Pill tone="success" icon={Check}>계약</Pill> : <StatusPill status={v.status} />
}
