import { AlertTriangle, ChevronRight, Plus } from 'lucide-react'
import { toast as sonner } from 'sonner'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Checklist } from '../components/Checklist'
import { EntitySheet } from '../components/EntitySheet'
import { DateInput, MoneyInput, SelectBox, TextInput } from '../components/form'
import { PayerPicker } from '../components/PayerPicker'
import { formatKoDate } from '../lib/dates'
import { itemAmounts } from '../lib/finance/budget'
import { uid } from '../lib/format'
import { addCheckGroup, addHomeCost, HOME_COST_PAYMENT, homeCheckGroups, homeItem, homePlan, LOAN_STEPS, loanStep, removeCheckGroup, removeHomeCost, renameCheckGroup, syncHomeItem, updateHomeCost } from '../lib/home'
import { fmtWon, isBlank, won } from '../lib/money'
import { checkText } from '../lib/validate'
import type { BudgetItem, HomeCheck, HomeFund, HomeTopic, Payer, Task, WonOrBlank } from '../lib/types'
import { AddRow, AreaCost, ChecklistGroups, SectionHead, TaskList, type CheckGroup } from '../components/AreaSections'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { InfoTip } from '../components/common'
import { cn } from '@/lib/utils'
import { areaItems, HOME_TOPIC_LABEL, HOME_TOPICS, homeTopicOfGroup, homeTopicOfItem, homeTopicOfTask } from '../lib/areas'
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

  const setCheck = (fn: (list: HomeCheck[]) => void) => update((d) => fn(d.homeChecks))
  const groups = homeCheckGroups(data)
  const [cost, setCost] = useState<CostForm | null>(null)
  const [groupEdit, setGroupEdit] = useState<{ id: string; name: string; builtin: boolean; topic?: HomeTopic } | null>(null)
  const [loanEdit, setLoanEdit] = useState(false)
  const saveCost = (c: CostForm) => {
    const x = { name: checkText(c.name, { max: 60 }).value, amount: won(c.amount), payer: c.payer, date: c.date || undefined }
    if (c.id) { update((d) => updateHomeCost(d, c.id, x)); toast('저장했어요') }
    else { update((d) => { addHomeCost(d, x, uid('i')) }); toast(`‘${x.name}’ ${fmtWon(x.amount)}을 신혼집 비용에 넣었어요`) }
  }
  const deleteCost = (id: string) => {
    let removed: ReturnType<typeof removeHomeCost> = null
    update((d) => { removed = removeHomeCost(d, id) })
    const r = removed as ReturnType<typeof removeHomeCost>
    if (!r) return
    sonner.success(`‘${r.item.name}’을 지웠어요`, { action: { label: '되돌리기', onClick: () => update((d) => { d.budget.items.splice(r.index, 0, r.item) }) }, duration: 6000 })
  }
  const deleteGroup = (id: string) => {
    let removed: ReturnType<typeof removeCheckGroup> = null
    update((d) => { removed = removeCheckGroup(d, id) })
    const r = removed as ReturnType<typeof removeCheckGroup>
    if (!r) return
    sonner.success(`‘${r.group.name}’ 묶음을 지웠어요`, { action: { label: '되돌리기', onClick: () => update((d) => {
      const gs = homeCheckGroups(d).map((g) => ({ ...g })); gs.splice(r.index, 0, r.group); d.homeCheckGroups = gs; d.homeChecks.push(...r.checks)
    }) }, duration: 6000 })
  }

  const empty = (v: unknown) => v === '' || v == null
  const inputRow = (label: string, value: React.ReactNode, blank: boolean) => (
    <button key={label} type="button" onClick={() => setEdit(true)} className="group/i flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left">
      <span className="text-[15px] text-muted-foreground">{label}</span>
      <span className={cn('flex min-w-0 items-center gap-1 text-right text-[15px]', blank ? 'font-semibold text-primary' : 'font-medium')}>{blank ? '입력' : value}<ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden /></span>
    </button>
  )
  const topicTasks = (topic: HomeTopic) => (t: Task) => homeTopicOfTask(t) === topic
  const topicItems = (topic: HomeTopic) => areaItems(data, 'home').filter((i) => homeTopicOfItem(i) === topic).sort((a, b) => a.order - b.order)
  const topicGroups = (topic: HomeTopic): CheckGroup[] => groups.filter((g) => homeTopicOfGroup(g) === topic).map((g) => {
    const list = data.homeChecks.filter((x) => x.stage === g.id)
    return {
      key: g.id, name: g.name, done: list.filter((x) => x.done).length, total: list.length,
      actions: <>
        <Button variant="outline" size="sm" onClick={() => setGroupEdit({ id: g.id, name: g.name, builtin: !!g.builtin })}>{g.builtin ? '이름 바꾸기' : '이름 바꾸기 · 지우기'}</Button>
      </>,
      content: <Checklist items={list} addLabel="확인할 것 추가"
        onToggle={(id, done) => setCheck((l) => { const x = l.find((k) => k.id === id); if (x) x.done = done })}
        onSave={(r) => setCheck((l) => { const x = l.find((k) => k.id === r.id); if (x) x.name = r.name })}
        onDelete={(id) => update((d) => { d.homeChecks = d.homeChecks.filter((k) => k.id !== id) })}
        onAdd={(name) => setCheck((l) => { l.push({ id: uid('hc'), stage: g.id, name, done: false }) })} />,
    }
  })
  const openCostItem = (i: BudgetItem) => { if (i.linked === 'homeOwnShare') { setEdit(true); return true } if (i.homeCost) { setCost({ id: i.id, ...costDraft(i) }); return true } return false }
  /** 주제 탭 한 칸: 정보 카드 → 할 일 → 체크리스트 묶음 → 비용 */
  const topic = (k: HomeTopic, info?: React.ReactNode) => (
    <TabsContent key={k} value={k}>
      {info}
      {/* 체크리스트 묶음이 없으면 빈 카드 대신 할 일 카드 맨 아래 작은 링크 */}
      <TaskList data={data} update={update} toast={toast} area="home" filter={topicTasks(k)} homeTopic={k}
        footer={topicGroups(k).length === 0 && (
          <button type="button" data-add-group="" onClick={() => setGroupEdit({ id: '', name: '', builtin: false, topic: k })} className="mt-1 flex min-h-11 items-center gap-1 self-start text-sm font-semibold text-primary hover:underline">
            <Plus className="size-4" aria-hidden />체크리스트 묶음 추가
          </button>
        )} />
      {topicGroups(k).length > 0 && <ChecklistGroups groups={topicGroups(k)} footer={<AddRow label="체크리스트 묶음 추가" onClick={() => setGroupEdit({ id: '', name: '', builtin: false, topic: k })} />} />}
      <AreaCost data={data} update={update} toast={toast} area="home" items={topicItems(k)} homeTopic={k} onOpenItem={openCostItem} />
    </TabsContent>
  )
  const step = LOAN_STEPS.indexOf(loanStatus as (typeof LOAN_STEPS)[number])

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList aria-label="신혼집 준비">
        {HOME_TOPICS.map((k) => <TabsTrigger key={k} value={k}>{HOME_TOPIC_LABEL[k]}</TabsTrigger>)}
      </TabsList>

      {topic('contract', (
        <Card className="gap-0 p-4 sm:px-5">
          <SectionHead title={<span className="flex items-center gap-1">전세 <InfoTip label="전세 설명">자기부담은 총 필요한 돈(비용)에 들어가요. 대출은 넣지 않아요.{p.ready && ' 이미 가진 돈이라 더 모을 돈은 늘지 않아요.'}</InfoTip></span>}>
            <Button variant="ghost" size="sm" className="text-primary" onClick={() => setEdit(true)}>고치기</Button>
          </SectionHead>
          <p className="num text-[15px]"><b className="text-lg">{fmtWon(h.deposit)}</b></p>
          <p className="tnum text-[13px] text-muted-foreground">= <span className="whitespace-nowrap">자기부담 {fmtWon(h.ownShare)}{p.ready ? ` (${HOLDER[p.holder]} 보유 ✓)` : ' (마련 전)'}</span> + <span className="whitespace-nowrap">대출 {fmtWon(p.loan)} ({loanStatus})</span></p>
          {p.short > 0 && <p className="mt-2 flex items-start gap-1.5 text-sm font-medium text-warning"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />보증금보다 {fmtWon(p.short)} 모자라요(비용에 더해요)</p>}
          <div className="mt-2 divide-y border-t">
            {inputRow('주소', h.address, empty(h.address))}
            {inputRow('입주일', h.moveIn && formatKoDate(h.moveIn), !h.moveIn)}
            {inputRow('계약금', <span className="num">{fmtWon(h.contractAmount)}{h.contractDate ? ` · ${formatKoDate(h.contractDate, { year: false })}` : ''}</span>, isBlank(h.contractAmount) && !h.contractDate)}
            {inputRow('잔금', <span className="num">{fmtWon(p.balance)}{h.balanceDate ? ` · ${formatKoDate(h.balanceDate, { year: false })}` : ''}</span>, !h.balanceDate)}
          </div>
        </Card>
      ))}

      {topic('loan', (
        <Card className="gap-0 p-4 sm:px-5">
          <SectionHead title="전세대출">
            <Button variant="ghost" size="sm" className="text-primary" onClick={() => setLoanEdit(true)}>고치기</Button>
          </SectionHead>
          <p className="num text-[15px]"><b className="text-lg">{fmtWon(p.loan)}</b>{!isBlank(h.loanExecuted) && won(h.loanExecuted) > 0 && <span className="text-[13px] text-muted-foreground"> (실행 금액)</span>}</p>
          <ol aria-label="대출 상태" className="mt-2 grid grid-cols-4 gap-1">
            {LOAN_STEPS.map((s, i) => (
              <li key={s} aria-current={i === step ? 'step' : undefined}
                className={cn('rounded-md px-1 py-2 text-center text-[13px] font-semibold', i === step ? 'bg-primary text-primary-foreground' : i < step ? 'bg-success-soft text-success' : 'bg-muted text-muted-foreground')}>{s}</li>
            ))}
          </ol>
        </Card>
      ))}

      {topic('furniture')}

      {topic('move', (
        <Card className="gap-0 p-4 sm:px-5">
          <div className="divide-y">{inputRow('입주일', h.moveIn && formatKoDate(h.moveIn), !h.moveIn)}</div>
        </Card>
      ))}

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
            {dp.short > 0 && <p className="text-sm font-medium text-warning">보증금 − 대출 − 자기부담 = {fmtWon(dp.short)} 모자라요. 이 금액도 비용에 넣어요.</p>}
          </>
        }}
        onSave={(d) => {
          const before = homeItem(data) ? itemAmounts(homeItem(data)!).effective : 0
          let after = 0
          update((x) => { x.homeFund = { ...x.homeFund, ...d, movedRows: x.homeFund.movedRows }; syncHomeItem(x); const it = homeItem(x); after = it ? itemAmounts(it).effective : 0 })
          toast(before !== after ? `저장했어요 · 비용의 전세 자기부담 ${fmtWon(before)} → ${fmtWon(after)}` : '저장했어요')
        }} />
      {cost && (
        <EntitySheet<CostForm> asDialog open onOpenChange={(o) => !o && setCost(null)} value={cost} startInEdit view={null}
          title={cost.id ? '신혼집 비용 고치기' : '신혼집 비용 추가'} 
          validate={(d) => [checkText(d.name, { required: true, max: 60, label: '이름' }).error, won(d.amount) === 0 ? '예상 금액을 넣어 주세요' : undefined].filter((e): e is string => !!e)}
          edit={(d, set, valid) => <>
            <TextInput label="이름" required max={60} placeholder="예: 입주 청소" value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
            <MoneyInput label="예상 금액" value={d.amount} onChange={(v) => set((x) => ({ ...x, amount: v }))} onValidity={valid('a')} />
            <DateInput label="결제일 (선택)" value={d.date} onChange={(v) => set((x) => ({ ...x, date: v }))} />
            <PayerPicker label="낼 사람 (선택)" value={d.payer} onChange={(v) => set((x) => ({ ...x, payer: v }))} />
          </>}
          onSave={saveCost}
          onDelete={cost.id ? () => deleteCost(cost.id) : undefined} deleteConfirm={`‘${cost.name}’ 항목을 지워요. 비용에서도 빠져요.`} />
      )}
      {groupEdit && (
        <EntitySheet<{ name: string }> asDialog open onOpenChange={(o) => !o && setGroupEdit(null)} value={{ name: groupEdit.name }} startInEdit view={null}
          title={groupEdit.id ? '체크리스트 묶음 이름' : '체크리스트 묶음 추가'} description={groupEdit.builtin ? '기본 묶음은 이름만 고칠 수 있어요.' : groupEdit.id ? undefined : '빈 체크리스트가 생겨요. 항목은 그 아래에서 추가해요.'}
          validate={(d) => [checkText(d.name, { required: true, max: 30, label: '묶음 이름' }).error].filter((e): e is string => !!e)}
          edit={(d, set) => <TextInput label="묶음 이름" required max={30} placeholder="예: 이사 날" value={d.name} onChange={(v) => set(() => ({ name: v }))} />}
          onSave={(d) => {
            const name = checkText(d.name, { max: 30 }).value
            if (groupEdit.id) update((x) => renameCheckGroup(x, groupEdit.id, name))
            else update((x) => addCheckGroup(x, name, uid('hg'), groupEdit.topic))
            toast(groupEdit.id ? '저장했어요' : `‘${name}’ 묶음을 만들었어요`)
          }}
          onDelete={groupEdit.id && !groupEdit.builtin ? () => deleteGroup(groupEdit.id) : undefined}
          deleteConfirm={`‘${groupEdit.name}’ 묶음과 그 안의 항목을 지워요.`} />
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
