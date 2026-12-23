import { useEffect, useRef, type RefObject } from 'react'
import { CLASSIC, createPainter, fonts, stampPicture, type Box, type EnvelopeText, type Look } from './paint'
import { createTearSound } from './tearSound'

const START = 30 // 처음부터 살짝 뜯겨 있는 귀퉁이(px)
const DONE = 0.8 // 이만큼 뜯으면 나머지는 저절로 뜯긴다

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * 봉인된 봉투. 윗부분을 손가락으로 그으면 그은 만큼 뜯기고, 손을 떼도 뜯긴 자리는 그대로 남는다.
 * 끌기 어려운 사람과 키보드 사용자를 위해 '봉투 열기' 단추를 함께 둔다.
 */
export function Envelope({ text, picture, sound, front, back, sealed, look = CLASSIC, onTorn }: {
  text: EnvelopeText
  /** 우표에 넣을 사진. 늦게 도착하면 그때 다시 그린다 */
  picture: Blob | undefined
  sound: boolean
  front: RefObject<HTMLCanvasElement>
  back: RefObject<HTMLCanvasElement>
  /** 다 뜯은 뒤에는 단추를 치우고 띠가 떨어지는 모습만 이어 그린다 */
  sealed: boolean
  look?: Look
  onTorn: (box: Box) => void
}) {
  const hit = useRef<HTMLDivElement>(null)
  const tearAll = useRef<() => void>(() => {})
  const torn = useRef(onTorn)
  torn.current = onTorn
  const { to, from, date } = text
  const stamp = useRef<HTMLCanvasElement | null>(null)
  const redraw = useRef<() => void>(() => {})

  useEffect(() => {
    if (!picture) return
    let live = true
    stampPicture(picture).then((c) => { if (live) { stamp.current = c; redraw.current() } }).catch(console.error)
    return () => { live = false }
  }, [picture])

  useEffect(() => {
    const el = hit.current!
    const paint = () => createPainter(front.current!, back.current!, { to, from, date }, stamp.current, look)
    let painter = paint()
    let alive = true
    let shown = START
    let target = START
    let auto = false
    let fallAt = 0
    let grip: { x: number; y: number; at: number } | null = null
    let audio: ReturnType<typeof createTearSound> = null
    let tick = 0
    let frame = 0
    let reported = false
    let last = 0
    let drawn = ''
    let stale = false
    const still = calm()

    const placeHit = () => {
      const { x, y, w, h } = painter.box
      el.style.cssText = `left:${x}px;top:${y - 30}px;width:${w}px;height:${h + 30}px`
    }
    const repaint = () => {
      const before = painter.box.w
      painter = paint()
      if (target > START) {
        const k = painter.box.w / before
        shown *= k
        target *= k
      }
      grip = null
      drawn = ''
      stale = false
      placeHit()
    }
    placeHit()
    // 뜯는 도중에는 봉투를 새로 그리느라 끊기지 않도록, 손을 뗀 뒤로 미룬다
    redraw.current = () => {
      if (!alive || fallAt) return
      if (grip || auto) stale = true
      else repaint()
    }
    // 글꼴을 받은 뒤 다시 그린다. 못 받으면 기본 글꼴 그대로 둔다
    Promise.all(fonts(look).map((f) => document.fonts.load(f, `${to}${from}0123456789.`))).then(redraw.current).catch(() => {})

    const loop = (now: number) => {
      const w = painter.box.w
      // 60Hz와 120Hz 화면에서 같은 빠르기로 움직이도록 지난 시간으로 계산한다
      const dt = Math.min(40, last ? now - last : 16)
      last = now
      if (fallAt) {
        const t = Math.min(1, (now - fallAt) / 1000)
        painter.draw(w, 0, Math.max(0.001, t))
        audio?.rip(0)
        if (t > 0.3 && !reported) {
          reported = true
          torn.current(painter.box)
        }
        if (t < 1) frame = requestAnimationFrame(loop)
        return
      }
      if (target >= w * DONE) auto = true
      if (auto) target = Math.min(w, target + (w * dt) / 700)
      const step = Math.min(w, target) - shown
      const pull = step > 0.3 ? step * (1 - Math.exp(-dt / 26)) : 0
      if (pull) {
        shown += pull
        if (shown - tick > 9) { tick = shown; navigator.vibrate?.(4) }
      } else shown = Math.min(w, target)
      audio?.rip((pull * 16) / dt)
      // 아직 손대지 않았으면 귀퉁이를 가끔 팔랑여 잡을 곳을 알려 준다
      const beat = (now % 2600) / 1100
      const flutter = !still && target === START && beat < 1 ? Math.sin(beat * Math.PI * 3) * 0.3 * (1 - beat) : 0
      const key = `${shown} ${flutter}`
      if (key !== drawn) { painter.draw(shown, flutter); drawn = key }
      if (shown >= w) fallAt = now
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)

    const hear = () => { if (sound && !audio) audio = createTearSound() }
    const down = (e: PointerEvent) => {
      if (auto) return
      el.setPointerCapture(e.pointerId)
      hear()
      grip = { x: e.clientX, y: e.clientY, at: target }
    }
    const move = (e: PointerEvent) => {
      if (!grip || auto) return
      const { x, w } = painter.box
      // 어디를 잡고 어느 쪽으로 그어도 뜯긴다. 가운데를 잡았으면 남은 거리에 맞춰 더 빨리 뜯긴다
      const room = Math.max(80, e.clientX >= grip.x ? x + w - grip.x : grip.x - x)
      const pulled = Math.hypot(e.clientX - grip.x, e.clientY - grip.y)
      target = Math.max(target, Math.min(w, grip.at + pulled * Math.max(1, (w - grip.at) / room)))
    }
    const up = () => {
      grip = null
      if (stale && !auto && !fallAt) repaint()
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    const onResize = () => redraw.current()
    window.addEventListener('resize', onResize)
    tearAll.current = () => { hear(); auto = true }

    return () => {
      alive = false
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      audio?.close()
    }
  }, [to, from, date, sound, front, back, look])

  return (
    <div hidden={!sealed}>
      <div ref={hit} className="seal-hit" aria-hidden="true" />
      <div className="seal-help">
        <p>봉투 위쪽을 손가락으로 죽 그어 뜯어 주세요</p>
        <button type="button" className="text-button" onClick={() => tearAll.current()}>봉투 열기</button>
      </div>
    </div>
  )
}
