import { Loader2 } from 'lucide-react'
import { Toaster } from '@/components/ui/sonner'
import { PasswordGate } from './components/PasswordGate'
import { useIsMobile } from './components/EntitySheet'
import { useAuth } from './lib/useAuth'
import { Planner } from './Planner'

export default function App() {
  const { user, ready } = useAuth()
  // 휴대폰은 위쪽, PC는 아래 가운데: 왼쪽 사이드바(저장 상태)·본문 체크박스 열·오른쪽 시트를 가리지 않게, 여러 개면 위로 쌓임
  const mobile = useIsMobile()
  return (
    <>
      {!ready ? <div className="grid min-h-screen place-items-center text-muted-foreground"><Loader2 className="size-6 animate-spin" /></div>
        : user ? <Planner /> : <PasswordGate />}
      <Toaster position={mobile ? 'top-center' : 'bottom-center'} expand visibleToasts={3} richColors closeButton toastOptions={{ className: 'text-[15px]' }} />
    </>
  )
}
