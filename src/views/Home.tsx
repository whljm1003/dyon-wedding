import { AlertTriangle, CheckCircle2, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Checklist } from '../components/Checklist'
import { EntitySheet, ListRow } from '../components/EntitySheet'
import { DateInput, MoneyInput, SelectBox, TextInput } from '../components/form'
import { ItemSheetById } from '../components/ItemSheet'
import { PayerPicker } from '../components/PayerPicker'
import { Pill } from '../components/status'
import { formatKoDate } from '../lib/dates'
import { itemAmounts } from '../lib/finance/budget'
import { uid } from '../lib/format'
import { HOME_ITEM, homeItem, homePlan, LOAN_STEPS, loanStep, syncHomeItem } from '../lib/home'
import { fmtWon, isBlank } from '../lib/money'
import type { HomeCheck, HomeFund } from '../lib/types'
import type { ViewProps } from './types'

/** 신혼집 관련 소비성 지출이 있는 예산 항목 */
const RELATED_ITEMS = ['i-broker', 'i-moving', 'i-move-etc', 'i-reserve-loan']
const STAGES: [HomeCheck['stage'], string][] = [['contract', '계약서 쓸 때'], ['balance', '잔금 치를 때'], ['loan', '전세대출']]
const HOLDER: Record<string, string> = { groom: '신랑', bride: '신부', both: '두 사람이 같이' }

/** 신혼집: 보증금(자기부담 + 대출) · 주소·입주·계약금·잔금 · 신혼집에 드는 돈 · 체크리스트 3개 */
export function Home({ data, update, toast }: ViewProps & { goView?: (v: 'wedding') => void }) {
  const [edit, setEdit] = useState(false)
  const [openItem, setOpenItem] = useState<string | null>(null)
  const h = data.homeFund
  const p = homePlan(h)
  const house = homeItem(data)
  const related = data.budget.items.filter((i) => (RELATED_ITEMS.includes(i.id) || i.categoryId === 'c-move') && i.id !== HOME_ITEM)
  const loanStatus = loanStep(h.loanStatus)
  const loanOk = ['승인', '실행', '실행 완료'].includes(loanStatus)

  const setCheck = (fn: (list: HomeCheck[]) => void) => update((d) => fn(d.homeChecks))

  return (
    <>
      {/* 1. 보증금 = 자기부담 + 대출 */}
      <Card className="gap-3 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[15px] font-semibold text-muted-foreground">전세보증금</div>
            <b className="num text-[1.6rem] leading-tight font-bold tracking-tight">{fmtWon(h.deposit)}</b>
          </div>
          <Button variant="outline" size="sm" onClick={() => setEdit(true)}><Pencil className="size-4" />수정</Button>
        </div>
        <div className="divide-y border-y">
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
            <span className="flex flex-wrap items-center gap-2"><span className="font-semibold">자기부담</span>
              {p.ready
                ? <span className="flex items-center gap-1 text-sm font-semibold text-success"><CheckCircle2 className="size-4" aria-hidden />{HOLDER[p.holder]}{p.holder === 'both' ? '' : '이'} 이미 가지고 있음</span>
                : <Pill tone="warning">아직 마련 전</Pill>}
            </span>
            <b className="num">{fmtWon(h.ownShare)}</b>
          </div>
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
            <span className="flex flex-wrap items-center gap-2"><span className="font-semibold">대출</span><Pill tone={loanOk ? 'success' : 'info'}>{loanStatus}</Pill></span>
            <b className="num">{fmtWon(p.loan)}</b>
          </div>
        </div>
        {p.short > 0 && (
          <p className="flex items-start gap-1.5 rounded-md bg-warning-soft px-3 py-2 text-sm font-medium text-warning">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>보증금보다 <b className="num">{fmtWon(p.short)}</b> 모자라요. 예산의 신혼집 항목에 더해 ‘더 모을 돈’에 들어가요.</span>
          </p>
        )}
        <p className="text-[13px] text-muted-foreground">자기부담 {fmtWon(p.need)}은 예산(총 필요한 돈)에 들어가요. 대출은 넣지 않아요.{p.ready && ' 이미 가진 돈이라 더 모을 돈은 늘지 않아요.'}</p>
      </Card>

      {/* 2. 주소·입주·계약금·잔금 */}
      <Card className="gap-1 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-bold">계약·입주</h3>
          <Button variant="ghost" size="sm" className="px-2 text-primary" onClick={() => setEdit(true)}>입력하기</Button>
        </div>
        <dl className="divide-y">
          {([
            ['주소', h.address || '아직 안 넣었어요'],
            ['입주일', h.moveIn ? formatKoDate(h.moveIn) : '미정'],
            ['계약금', isBlank(h.contractAmount) ? '미정' : <><span className="num">{fmtWon(h.contractAmount)}</span>{h.contractDate ? ` · ${formatKoDate(h.contractDate)} 입금` : ' · 입금일 미정'}</>],
            ['잔금', <><span className="num">{fmtWon(p.balance)}</span>{isBlank(h.balanceAmount) && !isBlank(h.contractAmount) ? ' (보증금 − 계약금)' : ''}{h.balanceDate ? ` · ${formatKoDate(h.balanceDate)}` : ' · 잔금일 미정'}</>],
          ] as [string, React.ReactNode][]).map(([k, v]) => (
            <div key={k} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 py-2">
              <dt className="text-[15px] text-muted-foreground">{k}</dt><dd className="text-right text-[15px] font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {house && (!h.contractDate || !h.balanceDate) && (
          <button type="button" onClick={() => setEdit(true)} className="flex min-h-11 items-center justify-between gap-2 rounded-md bg-info-soft px-3 text-left text-[15px] font-medium text-info">
            <span>신혼집 계약금·잔금 날짜 넣기</span><span className="shrink-0 text-sm font-semibold">입력 ›</span>
          </button>
        )}
        {house && house.payments.length > 0 && (
          <p className="text-[13px] text-muted-foreground">자기부담분이 결제 일정으로 들어가 대시보드 ‘쓸 돈’에 그 날짜에 보여요: {house.payments.map((x) => `${x.kind} ${fmtWon(x.amount)}`).join(' · ')}</p>
        )}
      </Card>

      {/* 3. 신혼집에 드는 돈 (예산에 포함) */}
      <Card className="gap-1 p-4 sm:p-5">
        <h3 className="text-lg font-bold">신혼집에 드는 돈 <span className="text-sm font-normal text-muted-foreground">(예산에 포함)</span></h3>
        <div className="divide-y">
          {related.map((i) => {
            const a = itemAmounts(i)
            return <ListRow key={i.id} onOpen={() => setOpenItem(i.id)} title={i.name} meta={<span>{a.paid ? `쓴 돈 ${fmtWon(a.paid)}` : '아직 안 냈어요'}</span>} right={<b className="text-base">{a.base ? fmtWon(a.base) : '—'}</b>} />
          })}
        </div>
      </Card>

      {/* 4. 체크리스트 3개 */}
      {STAGES.map(([stage, title]) => {
        const list = data.homeChecks.filter((x) => x.stage === stage)
        return (
          <Card key={stage} className="gap-1 p-4 sm:p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-lg font-bold">{title}</h3>
              <span className="num text-sm text-muted-foreground">{list.filter((x) => x.done).length} / {list.length}</span>
            </div>
            <Checklist items={list} addLabel={`${title} 확인할 것 추가`}
              onToggle={(id, done) => setCheck((l) => { const x = l.find((k) => k.id === id); if (x) x.done = done })}
              onSave={(r) => setCheck((l) => { const x = l.find((k) => k.id === r.id); if (x) x.name = r.name })}
              onDelete={(id) => update((d) => { d.homeChecks = d.homeChecks.filter((k) => k.id !== id) })}
              onAdd={(name) => setCheck((l) => { l.push({ id: uid('hc'), stage, name, done: false }) })} />
          </Card>
        )
      })}
      <p className="text-[13px] text-muted-foreground">기본 항목은 일반적인 안내 예시예요. 우리 상황에 맞게 고치거나 지워도 돼요.</p>

      <EntitySheet<HomeFund> open={edit} onOpenChange={setEdit} value={h} startInEdit title="신혼집 정보" view={null}
        edit={(d, set, valid) => {
          const dp = homePlan(d)
          const cur = loanStep(d.loanStatus)
          const loanOpts = [...LOAN_STEPS, ...(!(LOAN_STEPS as readonly string[]).includes(cur) ? [cur] : [])]
          return <>
            <TextInput label="주소" max={120} value={d.address ?? ''} onChange={(v) => set((x) => ({ ...x, address: v }))} />
            <DateInput label="입주일" value={d.moveIn} onChange={(v) => set((x) => ({ ...x, moveIn: v }))} />
            <MoneyInput label="전세보증금" value={d.deposit} onChange={(v) => set((x) => ({ ...x, deposit: v }))} onValidity={valid('dep')} />
            <div className="grid gap-4 sm:grid-cols-2">
              <MoneyInput label="자기부담" value={d.ownShare} onChange={(v) => set((x) => ({ ...x, ownShare: v }))} onValidity={valid('own')} />
              <MoneyInput label="대출(예상 또는 승인 금액)" value={d.loanExpected} onChange={(v) => set((x) => ({ ...x, loanExpected: v }))} onValidity={valid('le')} />
            </div>
            <PayerPicker label="자기부담을 가진 사람" value={d.ownShareHolder ?? 'groom'} onChange={(v) => set((x) => ({ ...x, ownShareHolder: v }))} />
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3">
              <Checkbox className="size-6" checked={!!d.ownShareReady} onCheckedChange={(c) => set((x) => ({ ...x, ownShareReady: !!c }))} />
              <span><span className="block font-semibold">자기부담을 이미 마련했어요</span><span className="block text-sm text-muted-foreground">그 사람의 가진 돈에 ‘신혼집용’으로 들어가요</span></span>
            </label>
            <SelectBox label="대출 상태" value={cur} onChange={(v) => set((x) => ({ ...x, loanStatus: v }))} options={loanOpts} />
            <div className="grid gap-4 sm:grid-cols-2">
              <MoneyInput label="계약금" value={d.contractAmount ?? ''} onChange={(v) => set((x) => ({ ...x, contractAmount: v }))} onValidity={valid('ca')} />
              <DateInput label="계약금 입금일" value={d.contractDate ?? ''} onChange={(v) => set((x) => ({ ...x, contractDate: v }))} />
              <MoneyInput label="잔금" placeholder={`비우면 ${fmtWon(Math.max(0, dp.deposit - dp.contract))}`} value={d.balanceAmount ?? ''} onChange={(v) => set((x) => ({ ...x, balanceAmount: v }))} onValidity={valid('ba')} />
              <DateInput label="잔금일" value={d.balanceDate ?? ''} onChange={(v) => set((x) => ({ ...x, balanceDate: v }))} />
            </div>
            {dp.short > 0 && <p className="text-sm font-medium text-warning">보증금 − 대출 − 자기부담 = {fmtWon(dp.short)} 모자라요. 이 금액도 예산에 넣어요.</p>}
          </>
        }}
        onSave={(d) => {
          const before = homeItem(data) ? itemAmounts(homeItem(data)!).effective : 0
          let after = 0
          update((x) => { x.homeFund = { ...x.homeFund, ...d, movedRows: x.homeFund.movedRows }; syncHomeItem(x); const it = homeItem(x); after = it ? itemAmounts(it).effective : 0 })
          toast(before !== after ? `저장했어요 · 예산의 신혼집 자기부담 ${fmtWon(before)} → ${fmtWon(after)}` : '저장했어요')
        }} />
      {openItem && <ItemSheetById data={data} update={update} toast={toast} id={openItem} onClose={() => setOpenItem(null)} />}
    </>
  )
}
