import { CheckCheck, FileUp } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Callout } from '../components/common'
import { PanelSheet } from '../components/EntitySheet'
import { fmtWon } from '../lib/money'
import { applySeed, parseSeed, type SeedFile, type SeedReport } from '../lib/seed'
import type { ViewProps } from './types'

export type MoneyTool = 'seed' | 'legacy' | 'detail' | null

/** 결혼식 준비·돈 자세히 화면 도구(… 메뉴): 초기값 가져오기(한 번만 쓰는 관리 기능), 이전 예산표(보관용 원본) */
export function MoneyTools({ data, update, toast, tool, setTool, onSeeded }: ViewProps & { tool: MoneyTool; setTool: (t: MoneyTool) => void; onSeeded: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [report, setReport] = useState<SeedReport | null>(null)
  const [pending, setPending] = useState<{ seed: SeedFile; report: SeedReport } | null>(null)

  async function pick(file?: File) {
    if (!file) return
    try {
      const seed = parseSeed(await file.text())
      const r = applySeed(structuredClone(data), seed)
      if (r.filled.length === 0) { setReport(r); toast('채울 빈 칸이 없어요 (이미 입력된 값은 그대로 둬요)'); return }
      setPending({ seed, report: r })
    } catch (e) {
      toast(e instanceof Error ? e.message : '초기값 파일을 읽지 못했어요')
    }
  }
  function confirm() {
    if (!pending) return
    update((d) => { applySeed(d, pending.seed) }, { noCashAdjust: true })
    setReport(pending.report)
    setPending(null)
    onSeeded()
    toast(`초기값 ${pending.report.filled.length}개 칸을 채웠어요`)
  }

  return (
    <>
      <PanelSheet open={tool === 'seed'} onOpenChange={(o) => !o && setTool(null)} title="초기값 가져오기" description="비어 있는 칸만 채우고, 이미 입력된 값은 바꾸지 않아요.">
        <p className="text-[15px] text-muted-foreground">리포 밖에 보관한 초기값 파일(예산 금액·가진 돈·저축·축의금·한도·신혼집)을 골라 주세요.</p>
        <input ref={fileRef} type="file" accept="application/json" hidden aria-label="초기값 파일" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
        <Button className="justify-self-start" onClick={() => fileRef.current?.click()}><FileUp className="size-4" />초기값 파일 고르기</Button>
        {report && (
          <Callout tone="success" icon={CheckCheck}>
            채움 {report.filled.length} · 유지 {report.kept.length}{report.unknown.length ? ` · 대상 없음 ${report.unknown.length}` : ''}
            {report.kept.length > 0 && <div className="mt-1 text-sm font-normal">이미 값이 있어 그대로 둔 칸: {report.kept.join(', ')}</div>}
          </Callout>
        )}
      </PanelSheet>

      <PanelSheet open={tool === 'legacy'} onOpenChange={(o) => !o && setTool(null)} title="이전 예산표" description="새 구조로 옮기기 전 원본이에요. 읽기 전용으로 보관해요. 지금 계산에는 쓰이지 않아요.">
        <ul className="divide-y rounded-xl border">
          {data.wedding.map((x) => (
            <li key={x.id} className="grid gap-1 px-4 py-3">
              <div className="flex items-baseline justify-between gap-3"><span className="font-semibold">{x.name}</span><b className="num">{fmtWon(x.budget)}</b></div>
              <div className="tnum text-[13px] text-muted-foreground">
                <span className="keep">견적 {fmtWon(x.quote)}</span> · <span className="keep">계약금 {fmtWon(x.deposit)}</span> · <span className="keep">잔금 {fmtWon(x.balance)}</span>{x.due ? <> · <span className="keep">지급일 {x.due}</span></> : null} · {x.status}
              </div>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">이전 목표 예산 {fmtWon(data.target)}</p>
      </PanelSheet>

      <AlertDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>초기값을 채울까요?</AlertDialogTitle>
            <AlertDialogDescription>비어 있는 <b>{pending?.report.filled.length}개</b> 칸을 초기값으로 채워요. 이미 입력된 값 {pending?.report.kept.length}개는 바꾸지 않아요.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">취소</AlertDialogCancel>
            <AlertDialogAction className="h-11" onClick={confirm}>채우기</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
