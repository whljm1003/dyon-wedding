import { AlertTriangle, ChevronRight } from 'lucide-react'
import { toast as sonner } from 'sonner'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { EntitySheet } from '../components/EntitySheet'
import { DateInput, MoneyInput, SelectBox, TextInput } from '../components/form'
import { PayerPicker } from '../components/PayerPicker'
import { formatKoDate } from '../lib/dates'
import { itemAmounts } from '../lib/finance/budget'
import { uid } from '../lib/format'
import { addHomeCost, HOME_COST_PAYMENT, PAY_BALANCE, homeItem, homePlan, LOAN_STEPS, loanStep, removeHomeCost, syncHomeItem, updateHomeCost } from '../lib/home'
import { fmtWon, isBlank, won } from '../lib/money'
import { checkText } from '../lib/validate'
import type { BudgetItem, HomeFund, HomeTopic, Payer, Task, WonOrBlank } from '../lib/types'
import { HomeFilter } from '../components/HomeTopics'
import { paymentRows, paymentTitle } from '../lib/paymentList'
import { todayStr } from '../lib/months'
import { AreaCost, OpenRow, SectionHead, TaskList } from '../components/AreaSections'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { InfoTip } from '../components/common'
import { cn } from '@/lib/utils'
import { areaItems, homeGroupRows, homeTopicOfItem, homeTopicOfTask } from '../lib/areas'
import type { ViewProps } from './types'

interface CostForm { id: string; name: string; amount: WonOrBlank; payer: Payer; date: string }
const costDraft = (i: BudgetItem) => {
  const p = i.payments.find((x) => x.id === HOME_COST_PAYMENT)
  return { name: i.name, amount: i.target, payer: p?.paidBy ?? 'both', date: p?.dueDate ?? '' } as Omit<CostForm, 'id'>
}
const HOLDER: Record<string, string> = { groom: '신랑', bride: '신부', both: '두 사람이 같이' }

/** 신혼집 준비: 할 일 · 비용 · 보증금(자기부담 + 대출) · 주소·입주·계약금·잔금 · 신혼집에 비용(직접 추가) · 체크리스트 묶음(직접 추가) */
export function Home({ data, update, toast, tab, setTab }: ViewProps & { tab: string; setTab: (t: string) => void }) {
  const [edit, setEdit] = useState(false)
  const h = data.homeFund
  const p = homePlan(h)
  const loanStatus = loanStep(h.loanStatus)

  const groups = homeGroupRows(data)
  const [topic, setTopic] = useState<HomeTopic>()
  const allItems = areaItems(data, 'home')
  const payments = paymentRows(allItems, todayStr())
  const depositRows = payments.filter(r => r.item.linked === 'homeOwnShare')
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))
  const next = payments.find(row => !row.payment.paid)
  const houseStatus = (kind: '계약금' | '잔금') => {
    const row = depositRows.find(r => r.payment.kind === kind)
    if (!row) return null
    return <span className={cn('block text-[13px]', row.payment.paid ? 'text-success' : row.status === '기한 지남' ? 'text-destructive' : 'text-muted-foreground')}>
      자기부담 {fmtWon(row.payment.amount)} · {row.status}
    </span>
  }
  const [cost, setCost] = useState<CostForm | null>(null)
  const [loanEdit, setLoanEdit] = useState(false)
  const saveCost = (c: CostForm) => {
    const x = { name: checkText(c.name, { max: 60 }).value, amount: won(c.amount), payer: c.payer, date: c.date || undefined }
    if (c.id) { update((d) => updateHomeCost(d, c.id, x)); toast('저장했어요') }
    else { update((d) => { addHomeCost(d, x, uid('i')) }); toast(`‘${x.name}’ ${fmtWon(x.amount)}을 신혼집 예상 비용에 넣었어요`) }
  }
  const deleteCost = (id: string) => {
    let removed: ReturnType<typeof removeHomeCost> = null
    update((d) => { removed = removeHomeCost(d, id) })
    const r = removed as ReturnType<typeof removeHomeCost>
    if (!r) return
    sonner.success(`‘${r.item.name}’을 삭제했어요`, { action: { label: '되돌리기', onClick: () => update((d) => { d.budget.items.splice(r.index, 0, r.item) }) }, duration: 6000 })
  }
  const empty = (v: unknown) => v === '' || v == null
  const inputRow = (label: string, value: React.ReactNode, blank: boolean) => (
    <button key={label} type="button" onClick={() => setEdit(true)} className="group/i flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left">
      <span className="text-[15px] text-muted-foreground">{label}</span>
      <span className={cn('flex min-w-0 items-center gap-1 text-right text-[15px]', blank ? 'font-semibold text-primary' : 'font-medium')}>{blank ? '입력' : value}<ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden /></span>
    </button>
  )
  const items = allItems.filter(i => !data.budget.separateDeposit || i.linked !== 'homeOwnShare').filter(i => !topic || homeTopicOfItem(i) === topic).sort((a, b) => a.order - b.order)
  const openCostItem = (i: BudgetItem) => { if (i.linked === 'homeOwnShare') { setEdit(true); return true } if (i.homeCost) { setCost({ id: i.id, ...costDraft(i) }); return true } return false }
  const step = LOAN_STEPS.indexOf(loanStatus as (typeof LOAN_STEPS)[number])

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList aria-label="신혼집 준비">
        <TabsTrigger value="todo">할 일</TabsTrigger>
        <TabsTrigger value="cost">비용</TabsTrigger>
        <TabsTrigger value="info">전세·대출</TabsTrigger>
      </TabsList>

      {tab === 'cost' && <HomeFilter value={topic} onChange={setTopic} />}
      <TabsContent value="todo">
        <TaskList data={data} update={update} toast={toast} area="home" homeTopic={topic}
          topicFilter={<HomeFilter value={topic} onChange={setTopic} />}
          filter={(t: Task) => !topic || homeTopicOfTask(t) === topic} groups={groups.filter(g => !topic || g.topic === topic)} />
      </TabsContent>
      <TabsContent value="cost">
        {data.budget.separateDeposit && (!topic || topic === 'contract') && depositRows.length > 0 && (
          <Card className="gap-0 p-4 sm:px-5">
            <SectionHead title="전세보증금 납부 내역">
              <Button variant="ghost" size="sm" className="text-primary" onClick={() => setTab('info')}>전세·대출 보기</Button>
            </SectionHead>
            <p className="mb-2 text-sm text-muted-foreground">전세대출을 포함한 총 납부액이에요. 결혼 비용과 보유 현금에서는 제외해요.</p>
            <dl className="divide-y">
              {depositRows.map(({ key, payment, date, status }) => (
                <div key={key} className="flex flex-wrap items-center justify-between gap-x-3 py-2 text-[15px]">
                  <dt>{payment.label || payment.kind}
                    <span className="block text-[13px] text-muted-foreground">
                      {[date && formatKoDate(date, { weekday: false }), payment.id !== PAY_BALANCE && payment.paidBy && HOLDER[payment.paidBy], payment.method].filter(Boolean).join(' · ')}
                    </span>
                  </dt>
                  <dd className="text-right">
                    <b className="num">{fmtWon(payment.id === PAY_BALANCE ? p.balance : payment.amount)}</b>
                    <span className={cn('block text-[13px]', payment.paid ? 'text-success' : status === '기한 지남' ? 'text-destructive' : 'text-muted-foreground')}>{status}</span>
                  </dd>
                  {payment.id === PAY_BALANCE && (
                    <dd className="num mt-1 flex w-full flex-wrap gap-x-2 text-[13px] text-muted-foreground">
                      <span>{HOLDER[payment.paidBy ?? p.holder]} 자기부담 {fmtWon(payment.amount)}</span>
                      <span>+ 전세대출 {won(h.loanExecuted) > 0 ? '실행액' : '예정액'} {fmtWon(p.loan)}</span>
                      {won(payment.amount) + p.loan !== p.balance && <span className="text-warning">자기부담금과 대출 합계가 잔금과 달라요.</span>}
                    </dd>
                  )}
                </div>
              ))}
            </dl>
          </Card>
        )}
        <AreaCost data={data} update={update} toast={toast} area="home" items={items} homeTopic={topic} onOpenItem={openCostItem} />
      </TabsContent>
      <TabsContent value="info">
        <Card className="gap-0 p-4 sm:px-5">
          <SectionHead title={<span className="flex items-center gap-1">전세 <InfoTip label="전세 설명">{data.budget.separateDeposit ? '보증금은 결혼 비용과 현금에서 제외해요. 납부 일정은 할 일에서 관리해요.' : '자기부담은 예상 비용에 들어가요. 대출은 넣지 않아요.'}</InfoTip></span>}>
            <Button variant="ghost" size="sm" className="text-primary" onClick={() => setEdit(true)}>수정</Button>
          </SectionHead>
          <label className="flex items-center gap-2 py-2 text-sm">
            <Checkbox checked={!!data.budget.separateDeposit} onCheckedChange={v => update(x => { x.budget.separateDeposit = v === true })} />
            전세보증금을 결혼 비용과 보유 현금에서 분리
          </label>
          <p className="num text-[15px]"><b className="text-lg">{fmtWon(h.deposit)}</b>{h.contractStatus && <span className="ml-2 text-sm text-muted-foreground">계약 {h.contractStatus}</span>}</p>
          <p className="tnum text-[13px] text-muted-foreground">= <span className="whitespace-nowrap">자기부담 {fmtWon(h.ownShare)}{p.ready ? ` (${HOLDER[p.holder]} 마련 ✓)` : ' (마련 전)'}</span> + <span className="whitespace-nowrap">대출 {fmtWon(p.loan)} ({loanStatus})</span></p>
          {p.short > 0 && <p className="mt-2 flex items-start gap-1.5 text-sm font-medium text-warning"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />보증금보다 {fmtWon(p.short)} 모자라요</p>}
          <div className="mt-2 divide-y border-t">
            {inputRow('주소', h.address, empty(h.address))}
            {inputRow('입주일', h.moveIn && formatKoDate(h.moveIn), !h.moveIn)}
            {inputRow('계약금', <span className="num">{fmtWon(h.contractAmount)}{h.contractDate ? ` · ${formatKoDate(h.contractDate, { year: false })}` : ''}{houseStatus('계약금')}</span>, isBlank(h.contractAmount) && !h.contractDate)}
            {inputRow('잔금', <span className="num">{fmtWon(p.balance)}{h.balanceDate ? ` · ${formatKoDate(h.balanceDate, { year: false })}` : ''}{houseStatus('잔금')}</span>, isBlank(h.deposit) && !h.balanceDate)}
            {next && <OpenRow title={<span>다음 결제 · {paymentTitle(next.item, next.payment)}</span>} value={fmtWon(next.payment.amount)}
              sub={next.date ? formatKoDate(next.date) + ' · ' + next.status : next.status} onClick={() => { setTopic(undefined); setTab(next.item.linked === 'homeOwnShare' ? 'todo' : 'cost') }} />}
          </div>
        </Card>

        <Card className="gap-0 p-4 sm:px-5">
          <SectionHead title="전세대출">
            <Button variant="ghost" size="sm" className="text-primary" onClick={() => setLoanEdit(true)}>수정</Button>
          </SectionHead>
          <p className="num text-[15px]"><b className="text-lg">{fmtWon(p.loan)}</b>{!isBlank(h.loanExecuted) && won(h.loanExecuted) > 0 && <span className="text-[13px] text-muted-foreground"> (실행 금액)</span>}</p>
          <ol aria-label="대출 상태" className="mt-2 grid grid-cols-4 gap-1">
            {LOAN_STEPS.map((s, i) => (
              <li key={s} aria-current={i === step ? 'step' : undefined}
                className={cn('rounded-md px-1 py-2 text-center text-[13px] font-semibold', i === step ? 'bg-primary text-primary-foreground' : i < step ? 'bg-success-soft text-success' : 'bg-muted text-muted-foreground')}>{s}</li>
            ))}
          </ol>
        </Card>
      </TabsContent>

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
              <span><span className="block font-semibold">자기부담을 이미 마련했어요</span><span className="block text-sm text-muted-foreground">{data.budget.separateDeposit ? '결혼 자금과 별도로 관리해요' : '그 사람의 가진 돈에 ‘신혼집용’으로 들어가요'}</span></span>
            </label>
            <SelectBox label="대출 상태" value={cur} onChange={(v) => set((x) => ({ ...x, loanStatus: v }))} options={loanOpts} />
            <div className="grid gap-4 sm:grid-cols-2">
              <MoneyInput label="계약금" value={d.contractAmount ?? ''} onChange={(v) => set((x) => ({ ...x, contractAmount: v }))} onValidity={valid('ca')} />
              <DateInput label="계약금 입금 기한" value={d.contractDate ?? ''} onChange={(v) => set((x) => ({ ...x, contractDate: v }))} />
              <MoneyInput label="잔금" placeholder={`비우면 ${fmtWon(Math.max(0, dp.deposit - dp.contract))}`} value={d.balanceAmount ?? ''} onChange={(v) => set((x) => ({ ...x, balanceAmount: v }))} onValidity={valid('ba')} />
              <DateInput label="잔금 입금 기한" value={d.balanceDate ?? ''} onChange={(v) => set((x) => ({ ...x, balanceDate: v }))} />
            </div>
            {dp.short > 0 && <p className="text-sm font-medium text-warning">보증금 − 대출 − 자기부담 = {fmtWon(dp.short)} 모자라요.</p>}
          </>
        }}
        onSave={(d) => {
          const before = homeItem(data) ? itemAmounts(homeItem(data)!).effective : 0
          let after = 0
          update((x) => { x.homeFund = { ...x.homeFund, ...d, movedRows: x.homeFund.movedRows }; syncHomeItem(x); const it = homeItem(x); after = it ? itemAmounts(it).effective : 0 })
          toast(before !== after ? `저장했어요 · 전세 자기부담 ${fmtWon(before)} → ${fmtWon(after)}` : '저장했어요')
        }} />
      {cost && (
        <EntitySheet<CostForm> asDialog open onOpenChange={(o) => !o && setCost(null)} value={cost} startInEdit view={null}
          title={cost.id ? '신혼집 비용 수정' : '신혼집 비용 추가'} 
          validate={(d) => [checkText(d.name, { required: true, max: 60, label: '이름' }).error, won(d.amount) === 0 ? '예상 금액을 넣어 주세요' : undefined].filter((e): e is string => !!e)}
          edit={(d, set, valid) => <>
            <TextInput label="이름" required max={60} placeholder="예: 입주 청소" value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
            <MoneyInput label="예상 금액" value={d.amount} onChange={(v) => set((x) => ({ ...x, amount: v }))} onValidity={valid('a')} />
            <DateInput label="결제일 (선택)" value={d.date} onChange={(v) => set((x) => ({ ...x, date: v }))} />
            <PayerPicker label="낼 사람 (선택)" value={d.payer} onChange={(v) => set((x) => ({ ...x, payer: v }))} />
          </>}
          onSave={saveCost}
          onDelete={cost.id ? () => deleteCost(cost.id) : undefined} deleteConfirm={`‘${cost.name}’ 항목을 삭제해요. 예상 비용에서도 빠져요.`} />
      )}
      {loanEdit && (
        <EntitySheet<Pick<HomeFund, 'loanStatus' | 'loanExpected' | 'loanExecuted'>> open onOpenChange={(o) => !o && setLoanEdit(false)} value={{ loanStatus: loanStatus, loanExpected: h.loanExpected, loanExecuted: h.loanExecuted }} startInEdit view={null} title="전세대출"
          edit={(d, set, valid) => <>
            <SelectBox label="대출 상태" value={d.loanStatus} onChange={(v) => set((x) => ({ ...x, loanStatus: v }))} options={[...LOAN_STEPS, ...(!(LOAN_STEPS as readonly string[]).includes(d.loanStatus) ? [d.loanStatus] : [])]} />
            <MoneyInput label="대출(예상 또는 승인 금액)" value={d.loanExpected} onChange={(v) => set((x) => ({ ...x, loanExpected: v }))} onValidity={valid('le')} />
            <MoneyInput label="실행 금액" value={d.loanExecuted} onChange={(v) => set((x) => ({ ...x, loanExecuted: v }))} onValidity={valid('lx')} />
          </>}
          onSave={(d) => { update((x) => { Object.assign(x.homeFund, d); syncHomeItem(x) }); toast('저장했어요') }} />
      )}
    </Tabs>
  )
}
