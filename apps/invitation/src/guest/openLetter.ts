import type { Box } from './paint'

const OUT = 'cubic-bezier(.3,.7,.2,1)'
const BOTH = 'cubic-bezier(.4,0,.2,1)'
const TOP_SHUT = 'rotateX(-179.5deg)'
const BOTTOM_SHUT = 'rotateX(179deg)'

/**
 * 봉투에서 접힌 편지가 빠져나와 펼쳐지는 장면.
 * 편지는 화면에 실제로 놓일 그 편지다. 접어서 봉투 안에 넣어 둔 모습에서 시작해 제자리로 돌아온다.
 */
export async function openLetter(sheet: HTMLElement, canvases: HTMLElement[], box: Box): Promise<() => void> {
  const [top, middle, bottom] = Array.from(sheet.children) as HTMLElement[]
  const home = sheet.getBoundingClientRect()
  const m = { y: middle.getBoundingClientRect().top - home.top, w: middle.offsetWidth, h: middle.offsetHeight }
  const vh = window.innerHeight
  const scale = Math.min(1, (box.w - 26) / m.w, (box.h - box.tear - 14) / m.h)

  // 접힌 편지의 윗변 가운데를 봉투 가운데의 높이 y에 두는 변환
  sheet.style.transformOrigin = `${m.w / 2}px ${m.y}px`
  const at = (y: number, k: number) =>
    `translate(${box.x + box.w / 2 - (home.left + m.w / 2)}px, ${y - (home.top + m.y)}px) scale(${k})`
  const inside = at(box.y + box.tear + 6, scale)
  const out = at(box.y + box.tear - m.h * scale - 14, scale)
  const near = at(Math.max(16, (vh - m.h) / 2), 1)

  const all: Animation[] = []
  const play = (el: HTMLElement, from: Keyframe, to: Keyframe, duration: number, easing: string, delay = 0) => {
    const a = el.animate([from, to], { duration, delay, easing, fill: 'both' })
    all.push(a)
    return a.finished
  }
  const move = (from: string, to: string, duration: number, easing: string, delay = 0) =>
    play(sheet, { transform: from }, { transform: to }, duration, easing, delay)

  top.style.transform = TOP_SHUT
  bottom.style.transform = BOTTOM_SHUT
  await move(inside, out, 950, OUT, 120)
  for (const c of canvases) {
    void play(c, { transform: 'none' }, { transform: `translateY(${vh - box.y + 60}px) rotate(3deg)` }, 700, 'cubic-bezier(.5,0,.9,.6)')
  }
  await move(out, near, 750, OUT)
  await Promise.all([
    move(near, 'translate(0px, 0px) scale(1)', 1300, BOTH),
    play(top, { transform: TOP_SHUT }, { transform: 'rotateX(0deg)' }, 950, BOTH),
    play(bottom, { transform: BOTTOM_SHUT }, { transform: 'rotateX(0deg)' }, 950, BOTH, 350),
  ])
  return () => {
    // 봉투는 화면 밖에 떨어진 채로 둔다. 여기서 되돌리면 지워지기 직전에 한 번 다시 보인다
    all.forEach((a) => { if (!canvases.includes((a.effect as KeyframeEffect).target as HTMLElement)) a.cancel() })
    sheet.style.transformOrigin = top.style.transform = bottom.style.transform = ''
  }
}
