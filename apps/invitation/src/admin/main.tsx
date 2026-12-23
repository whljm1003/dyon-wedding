import { StrictMode, useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { normalize, type Content } from '../lib/content'
import { inviteUrl } from '../lib/links'
import { getStore, isDemo } from '../lib/store'
import { Loaded } from '../ui/Loaded'
import '../ui/base.css'
import '../album/album.css'
import './admin.css'
import { AlbumTab } from './AlbumTab'
import { ContentTab } from './ContentTab'
import { LinksTab } from './LinksTab'
import { RepliesTab } from './RepliesTab'

const auth = () => import('../lib/auth')
const TABS = { content: '청첩장 내용', replies: '참석 답장', links: '보낼 주소', album: '사진 모으기 QR' } as const
type Tab = keyof typeof TABS

function Login() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await (await auth()).logIn(password)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }
  return (
    <main className="login">
      <h1>청첩장 관리</h1>
      <form onSubmit={submit}>
        <label className="field">플래너와 같은 비밀번호
          <input type="password" required autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <button className="button button-solid" disabled={busy}>{busy ? '확인하는 중' : '들어가기'}</button>
      </form>
    </main>
  )
}

function Admin({ initial }: { initial: Content }) {
  const [tab, setTab] = useState<Tab>('content')
  const [saved, setSaved] = useState(initial)
  return (
    <div className="admin">
      <header>
        <h1>청첩장 관리</h1>
        <a href={inviteUrl()} target="_blank" rel="noreferrer">청첩장 열어 보기</a>
        {!isDemo && <button type="button" className="text-button" onClick={() => { void auth().then((a) => a.logOut()) }}>잠그기</button>}
      </header>
      {isDemo && <p className="demo">체험 상태입니다. Firebase가 연결되지 않아 이 브라우저에만 저장됩니다.</p>}
      <nav aria-label="관리 메뉴">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button key={t} type="button" aria-current={t === tab ? 'page' : undefined} onClick={() => setTab(t)}>{TABS[t]}</button>
        ))}
      </nav>
      {/* 다른 메뉴에 다녀와도 쓰던 내용이 남도록 숨기기만 한다 */}
      <main hidden={tab !== 'content'}><ContentTab saved={saved} onSaved={setSaved} /></main>
      {tab !== 'content' && (
        <main>
          {tab === 'replies' && <RepliesTab />}
          {tab === 'links' && <LinksTab />}
          {tab === 'album' && <AlbumTab content={saved} onSaved={setSaved} />}
        </main>
      )}
    </div>
  )
}

function Gate() {
  const [login, setLogin] = useState<boolean | null>(isDemo ? true : null)
  const [broken, setBroken] = useState('')
  useEffect(() => {
    if (isDemo) return
    let stop = () => {}
    let live = true
    auth().then((a) => { if (live) stop = a.watchLogin(setLogin) }, (e: Error) => setBroken(e.message))
    return () => { live = false; stop() }
  }, [])
  if (broken) return <p className="notice" role="alert">{broken}</p>
  if (login === null) return <p className="notice notice-late" role="status">불러오는 중</p>
  if (!login) return <Login />
  return (
    <Loaded load={async () => normalize(await (await getStore()).getContent())} failed="저장된 내용을 불러오지 못했습니다.">
      {(content) => <Admin initial={content} />}
    </Loaded>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Gate /></StrictMode>)
