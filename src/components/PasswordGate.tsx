import { signInWithEmailAndPassword } from 'firebase/auth'
import { AlertCircle, Eye, EyeOff, Loader2, Lock } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { auth, LOGIN_EMAIL, missingEnv } from '../lib/firebase'
import { AppName } from './common'

const ERRORS: Record<string, string> = {
  'auth/invalid-credential': '비밀번호가 맞지 않아요.',
  'auth/wrong-password': '비밀번호가 맞지 않아요.',
  'auth/too-many-requests': '시도가 너무 많아요. 잠시 후 다시 시도하세요.',
  'auth/network-request-failed': '네트워크 연결을 확인하세요.',
  'auth/user-not-found': '공용 계정이 없어요. Firebase Authentication에서 계정을 만들어 주세요.',
  'auth/operation-not-allowed': 'Firebase에서 이메일/비밀번호 로그인을 켜 주세요.',
}

export function PasswordGate() {
  const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!auth) return
    if (!pw) { setMsg('비밀번호를 입력해 주세요.'); return }
    setBusy(true)
    setMsg('')
    try {
      await signInWithEmailAndPassword(auth, LOGIN_EMAIL, pw)
    } catch (err: any) {
      setMsg(ERRORS[err?.code] ?? '입장하지 못했어요: ' + (err?.message ?? err))
      setPw('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background p-4">
      <Card className="w-full max-w-md gap-6 p-6 sm:p-8">
        <div>
          <div className="text-sm text-muted-foreground">2027년 9월 11일 토요일</div>
          <AppName as="h1" stacked className="mt-2 text-[2rem]" />
          <p className="mt-2 text-[15px] text-muted-foreground">두 사람만 쓰는 결혼·신혼집 준비 공간이에요.</p>
        </div>
        {missingEnv.length ? (
          <p className="rounded-lg bg-danger-soft p-3 text-sm text-destructive">
            Firebase 설정값이 없어요. 환경변수 또는 GitHub Secrets에 다음 값을 넣어 주세요:<br />
            {missingEnv.map((k) => <code key={k} className="mr-1 rounded bg-card px-1">{k}</code>)}
          </p>
        ) : (
          <form onSubmit={submit} className="grid gap-3" noValidate>
            <Label htmlFor="pw" className="text-sm font-semibold">비밀번호</Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
              <Input id="pw" type={show ? 'text' : 'password'} autoComplete="current-password" autoFocus value={pw}
                aria-invalid={!!msg || undefined} onChange={(e) => { setPw(e.target.value); setMsg('') }} className="h-12 pr-12 pl-10 text-base" />
              <Button type="button" variant="ghost" size="icon" className="absolute top-1/2 right-0.5 -translate-y-1/2" aria-label={show ? '비밀번호 숨기기' : '비밀번호 보기'} onClick={() => setShow(!show)}>
                {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
              </Button>
            </div>
            {msg && <p role="alert" className="flex items-center gap-2 text-sm font-medium text-destructive"><AlertCircle className="size-4" />{msg}</p>}
            <Button type="submit" size="lg" disabled={busy} className="mt-1 w-full">{busy ? <><Loader2 className="size-5 animate-spin" />확인 중…</> : '입장하기'}</Button>
          </form>
        )}
        <p className="text-sm text-muted-foreground">한 번 입장하면 이 브라우저에서는 ‘잠그기’를 누르기 전까지 유지돼요.</p>
      </Card>
    </div>
  )
}
