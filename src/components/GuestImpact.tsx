import type { guestImpact } from '../lib/guests'
import { fmtWon } from '../lib/money'

export function GuestImpact({ impact }: { impact: ReturnType<typeof guestImpact> }) {
  if (!impact) return null
  const { contract, guests, extra, cost, addedGift, net } = impact
  return <div className="grid gap-1 rounded-md bg-muted/50 px-3 py-3 text-sm">
    <p className="flex flex-wrap justify-between gap-x-3 font-semibold">
      <span>계약 {contract}명 → 예상 {guests}명</span>
      <span className="num text-primary">{net === 0 ? '예상 부담 변화 없음' : '예상 부담 ' + fmtWon(Math.abs(net)) + (net > 0 ? ' 증가' : ' 감소')}</span>
    </p>
    <p className="num text-muted-foreground">{extra}명 추가 비용 {fmtWon(cost)} · 추가 예상 축의금 {fmtWon(addedGift)}</p>
    <p className="text-muted-foreground">두 금액 모두 위 인원 기준 추정치예요. 축의금은 수령 전 결제에 쓸 수 없어요.</p>
  </div>
}
