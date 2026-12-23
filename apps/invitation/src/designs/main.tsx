import { StrictMode, useEffect, useRef, useState, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import type { Content } from '../lib/content'
import { getStore } from '../lib/store'
import { Design, DESIGNS, type DesignId } from './design'

/** 디자인 시안 네 가지를 견줘 보는 화면. 하나로 정하면 이 폴더(designs)는 지운다. */
const query = new URLSearchParams(location.search)
const chosen = DESIGNS.find((d) => String(d.id) === query.get('d'))
const still = query.has('still')
const to = query.get('to') ?? ''
const link = (d?: DesignId) => `?${new URLSearchParams({ ...(d && { d: String(d) }), ...(to && { to }) })}`

type View = ComponentType<{ content: Content; still: boolean }>
/** 시안마다 글꼴과 색이 달라서, 고른 시안의 스타일만 불러온다 */
async function load(d: DesignId): Promise<View> {
  if (d === 4) return (await import('./classic')).Invitation
  const [{ Invitation }] = await Promise.all([import('./shared'), d === 1 ? import('./d1.css') : d === 2 ? import('./d2.css') : import('./d3.css')])
  return Invitation
}

function Shot({ d }: { d: DesignId }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setScale(e.contentRect.width / 390))
    o.observe(box.current!)
    return () => o.disconnect()
  }, [])
  return (
    <div className="shot" ref={box} aria-hidden="true">
      {scale > 0 && <iframe src={`${link(d)}&still`} title="" tabIndex={-1} style={{ scale: String(scale) }} />}
    </div>
  )
}

function Chooser() {
  return (
    <main className="chooser">
      <h1>어떤 청첩장이 마음에 드세요?</h1>
      <p>하나씩 눌러서 봉투를 뜯어 보세요. 사진은 예시이고, 시안에서 보낸 답장은 저장되지 않습니다.</p>
      <ul>
        {DESIGNS.map(({ id, name, about }) => (
          <li key={id}><a href={link(id)}><Shot d={id} /><strong>{id}. {name}</strong><span>{about}</span></a></li>
        ))}
      </ul>
    </main>
  )
}

const Dock = ({ d }: { d: (typeof DESIGNS)[number] }) => (
  <nav className="dock" aria-label="시안 고르기">
    <strong>{d.id}. {d.name}</strong>
    {DESIGNS.map(({ id, name }) => <a key={id} href={link(id)} aria-label={`${id}번 ${name}`} aria-current={id === d.id ? 'page' : undefined}>{id}</a>)}
    <a href={link()}>목록</a>
  </nav>
)

async function start() {
  const root = createRoot(document.getElementById('root')!)
  if (!chosen) {
    await import('./chooser.css')
    return root.render(<StrictMode><Chooser /></StrictMode>)
  }
  document.documentElement.classList.add(`d${chosen.id}`, still ? 'still' : 'docked')
  const [View, content] = await Promise.all([load(chosen.id), getStore().then((s) => s.getContent()), import('./dock.css')])
  root.render(
    <StrictMode>
      <Design.Provider value={chosen.id}>
        <View content={content!} still={still} />
        {!still && <Dock d={chosen} />}
      </Design.Provider>
    </StrictMode>,
  )
}
start().catch((e) => {
  console.error(e)
  document.getElementById('root')!.textContent = '시안을 불러오지 못했습니다. 새로 고침해 주세요.'
})
