import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Content } from '../lib/content'
import { recipient } from '../lib/links'
import { calm, Envelope } from '../guest/Envelope'
import { Film } from '../guest/Film'
import type { Box } from '../guest/paint'
import { Gallery, usePrints } from './Gallery'
import { Letter } from './Letter'
import { openLetter } from './openLetter'
import { LOOKS, useDesign } from './design'
import { ReplyCard } from './ReplyCard'
import { AlbumLink, Closing, Contacts, Gifts, Greeting, Place, usePhotos, When } from './sections'

export function Invitation({ content: c, still }: { content: Content; /** 봉투 없이 펼친 모습만 보인다(시안 고르기 화면의 작은 그림) */ still: boolean }) {
  const design = useDesign()
  const [phase, setPhase] = useState<'sealed' | 'opening' | 'open'>(still ? 'open' : 'sealed')
  const guest = useMemo(() => recipient(new URLSearchParams(location.search).get('to')), [])
  const front = useRef<HTMLCanvasElement>(null)
  const back = useRef<HTMLCanvasElement>(null)
  const main = useRef<HTMLElement>(null)
  const letter = useRef<HTMLElement>(null)
  const box = useRef<Box | null>(null)

  // 봉투가 닫혀 있는 동안에는 뒤의 내용을 스크롤하거나 탭으로 옮겨 갈 수 없게 한다
  useEffect(() => {
    if (phase === 'open') {
      if (!still) letter.current?.focus({ preventScroll: true })
      return
    }
    history.scrollRestoration = 'manual'
    window.scrollTo(0, 0)
    const page = main.current!
    page.inert = true
    document.documentElement.classList.add('locked')
    return () => {
      page.inert = false
      document.documentElement.classList.remove('locked')
    }
  }, [phase, still])

  const onTorn = useCallback((b: Box) => {
    box.current = b
    setPhase(calm() ? 'open' : 'opening')
  }, [])

  // 화면에 칠해지기 전에 사진을 접어 봉투에 넣어야, 다 펼친 사진이 한순간 비치지 않는다
  useLayoutEffect(() => {
    if (phase !== 'opening') return
    let live = true
    const finish = () => { if (live) setPhase('open') }
    // 장면이 중간에 끊겨도 첫 화면은 반드시 보이게 한다
    const guard = setTimeout(finish, 6000)
    openLetter(letter.current!, [front.current!, back.current!], box.current!).then((reset) => { reset(); finish() }, finish)
    return () => { live = false; clearTimeout(guard) }
  }, [phase])

  const photos = usePhotos(c.photoIds)
  const { print, color, viewer } = usePrints(photos, c.mono)
  // 첫 장은 첫 화면, 둘째 장은 초대하는 말 위, 넉넉하면 마지막 장은 답장 위에 놓고 나머지를 사진집으로 묶는다
  const last = photos.length >= 4 ? photos.length - 1 : photos.length
  const names = `${c.groom.name}, ${c.bride.name}`
  const text = useMemo(() => ({ to: guest.label, from: `${names} 드림`, date: c.date }), [guest, names, c.date])

  return (
    <div className="stage" data-phase={phase}>
      {phase !== 'open' && <canvas ref={back} className="mail mail-back" aria-hidden="true" />}
      <main ref={main}>
        <Letter ref={letter} content={c} photo={photos[0]} mono={c.mono} />
        <div className="enclosed">
          <Greeting content={c} to={guest.label} picture={photos.length > 1 && print(1)} />
          <Gallery photos={photos} from={2} to={last} print={print} color={color} />
          <Film video={c.video} />
          <When content={c} />
          <Place content={c} />
          <ReplyCard content={c} guestName={guest.name} picture={last < photos.length && print(last)} />
          <Gifts accounts={c.accounts} />
          <Contacts content={c} />
          {c.albumKey && <AlbumLink albumKey={c.albumKey} />}
          <Closing content={c} onReseal={() => setPhase('sealed')} />
        </div>
        {viewer}
      </main>
      {phase !== 'open' && <canvas ref={front} className="mail mail-front" aria-hidden="true" />}
      {phase !== 'open' && <Envelope text={text} picture={photos[0]?.thumb} sealed={phase === 'sealed'} sound={c.tearSound} look={LOOKS[design]} front={front} back={back} onTorn={onTorn} />}
    </div>
  )
}
