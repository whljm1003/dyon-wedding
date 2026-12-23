import { curl, lineAt, liftFor, rng, STEP, tearLine } from '../lib/tear'

/** 봉투 한 장을 캔버스 두 장에 나눠 그린다. 뒤(안감)와 앞(겉면) 사이로 편지가 빠져나온다. */
export interface EnvelopeText { to: string; from: string; date: string }
export interface Box {
  x: number
  y: number
  w: number
  h: number
  /** 뜯는 선의 높이(봉투 위에서부터) */
  tear: number
}

/** 봉투의 색과 활자. 색은 뒤에 투명도를 붙이므로 여섯 자리로 적는다 */
export interface Look {
  cover: string
  ink: string
  /** 찢긴 자리에 보이는 종이 속살 */
  fiber: string
  type: string
  /** 활판으로 찍은 듯한 두 줄 테두리 */
  frame: boolean
}
export const CLASSIC: Look = { cover: '#2b4136', ink: '#f1ede1', fiber: '#e6dfcc', type: '"Song Myung", serif', frame: true }
const PEN = '"Nanum Brush Script", cursive'
/** 그림에 쓰는 글꼴. 받은 뒤에 다시 그려야 한다 */
export const fonts = (l: Look) => [`40px ${PEN}`, `500 40px ${l.type}`]

export function envelopeBox(vw: number, vh: number): Box {
  const w = Math.round(Math.min(vw - 32, 480, vh * 0.8))
  const h = Math.round(w * 0.66)
  return { x: Math.round((vw - w) / 2), y: Math.round((vh - h) * 0.5), w, h, tear: Math.round(w * 0.092) }
}

function surface(w: number, h: number, dpr: number) {
  const c = document.createElement('canvas')
  c.width = Math.ceil(w * dpr)
  c.height = Math.ceil(h * dpr)
  const ctx = c.getContext('2d')!
  ctx.scale(dpr, dpr)
  return { c, ctx }
}

function fitText(ctx: CanvasRenderingContext2D, s: string, size: number, max: number) {
  ctx.font = `${size}px ${PEN}`
  const w = ctx.measureText(s).width
  if (w > max) ctx.font = `${(size * max) / w}px ${PEN}`
}

/** 지폐·우표에 쓰는 세밀한 선무늬(기요셰). 물결치는 원을 조금씩 돌려 겹친다 */
function rosette(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  for (let k = 0; k < 9; k++) {
    ctx.beginPath()
    for (let i = 0; i <= 180; i++) {
      const a = (i / 180) * Math.PI * 2
      const d = r * (0.62 + 0.36 * Math.sin(a * 6 + (k * Math.PI) / 4.5))
      ctx.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d)
    }
    ctx.stroke()
  }
}

/** 우표 그림이 될 사진을 흑백으로 바꾼다. 캔버스 filter를 못 쓰는 사파리가 있어 점마다 직접 계산한다 */
export async function stampPicture(photo: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(photo)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const w = 230
    const h = 285
    const { c, ctx } = surface(w, h, 1)
    // 우표는 작으니 조금 당겨 넣는다. 사람은 대개 사진 가운데보다 아래에 있다
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight) * 1.35
    const [iw, ih] = [img.naturalWidth * k, img.naturalHeight * k]
    ctx.drawImage(img, (w - iw) / 2, (h - ih) * 0.72, iw, ih)
    const px = ctx.getImageData(0, 0, w, h)
    for (let i = 0; i < px.data.length; i += 4) {
      const l = 0.3 * px.data[i] + 0.59 * px.data[i + 1] + 0.11 * px.data[i + 2]
      px.data[i] = px.data[i + 1] = px.data[i + 2] = l
    }
    ctx.putImageData(px, 0, 0)
    return c
  } finally {
    URL.revokeObjectURL(url)
  }
}

function stamp(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, picture: HTMLCanvasElement | null, l: Look) {
  const w = 58 * u
  const h = 70 * u
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = l.ink
  ctx.fillRect(0, 0, w, h)
  // 우표 톱니: 가장자리를 봉투 색 반원으로 파낸다
  ctx.fillStyle = l.cover
  const bite = (cx: number, cy: number) => { ctx.beginPath(); ctx.arc(cx, cy, 1.8 * u, 0, 7); ctx.fill() }
  for (let i = 0; i <= 10; i++) { bite((w * i) / 10, 0); bite((w * i) / 10, h) }
  for (let i = 0; i <= 12; i++) { bite(0, (h * i) / 12); bite(w, (h * i) / 12) }
  const m = 6 * u
  if (picture) ctx.drawImage(picture, m, m, w - 2 * m, h - 2 * m)
  else {
    ctx.strokeStyle = l.cover
    ctx.lineWidth = 0.45 * u
    ctx.strokeRect(m, m, w - 2 * m, h - 2 * m)
    ctx.beginPath(); ctx.rect(m, m, w - 2 * m, h - 2 * m); ctx.clip()
    rosette(ctx, w / 2, h / 2, 25 * u)
  }
  ctx.restore()
}

function postmark(ctx: CanvasRenderingContext2D, cx: number, cy: number, u: number, date: string, l: Look) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(-0.16)
  ctx.globalAlpha = 0.86
  ctx.strokeStyle = ctx.fillStyle = l.ink
  ctx.lineWidth = 1.1 * u
  for (const r of [27, 23.5]) { ctx.beginPath(); ctx.arc(0, 0, r * u, 0, 7); ctx.stroke() }
  for (let i = 0; i < 5; i++) {
    const y = (i - 2) * 7 * u
    ctx.beginPath()
    ctx.moveTo(-30 * u, y)
    for (let k = 0; k < 4; k++) ctx.quadraticCurveTo((-36 - k * 13) * u, y + (k % 2 ? 4 : -4) * u, (-43 - k * 13) * u, y)
    ctx.stroke()
  }
  ctx.textAlign = 'center'
  const [y, m, d] = date.split('-').map(Number)
  ctx.font = `500 ${11.5 * u}px ${l.type}`
  ctx.fillText(`${y}`, 0, -3 * u)
  ctx.fillText(`${m}. ${d}.`, 0, 11 * u)
  ctx.restore()
}

function cover(b: Box, t: EnvelopeText, dpr: number, picture: HTMLCanvasElement | null, l: Look) {
  const { c, ctx } = surface(b.w, b.h, dpr)
  const u = b.w / 358
  ctx.fillStyle = l.cover
  ctx.fillRect(0, 0, b.w, b.h)
  // 결이 가로로 난 고급 편지지(레이드지)
  ctx.fillStyle = 'rgba(255,255,255,.028)'
  for (let y = 0; y < b.h; y += 3) ctx.fillRect(0, y, b.w, 1)
  const next = rng(11)
  for (let i = 0; i < 1800 * u; i++) {
    ctx.fillStyle = next() > 0.5 ? 'rgba(255,255,240,.04)' : 'rgba(0,10,5,.09)'
    ctx.fillRect(next() * b.w, next() * b.h, 1 + next() * 4, 0.8)
  }
  ctx.fillStyle = 'rgba(255,255,255,.12)'
  ctx.fillRect(0, 0, b.w, 1)
  ctx.fillStyle = 'rgba(0,10,5,.25)'
  ctx.fillRect(0, b.h - 1.5, b.w, 1.5)

  // 뜯는 선
  ctx.strokeStyle = `${l.ink}80`
  ctx.lineWidth = 1
  ctx.setLineDash([5 * u, 4 * u])
  ctx.beginPath(); ctx.moveTo(0, b.tear); ctx.lineTo(b.w, b.tear); ctx.stroke()
  ctx.setLineDash([])

  // 활판으로 찍은 듯한 두 줄 테두리
  for (const [gap, width] of l.frame ? [[9, 1.3], [12, 0.5]] : []) {
    ctx.strokeStyle = `${l.ink}9e`
    ctx.lineWidth = width * u
    ctx.strokeRect(gap * u, b.tear + gap * u, b.w - 2 * gap * u, b.h - b.tear - 2 * gap * u)
  }

  ctx.fillStyle = l.ink
  fitText(ctx, t.from, 24 * u, b.w * 0.42)
  ctx.fillText(t.from, 25 * u, b.tear + 37 * u)
  stamp(ctx, b.w - 82 * u, b.tear + 21 * u, u, picture, l)
  postmark(ctx, b.w - 99 * u, b.tear + 72 * u, u, t.date, l)

  // 받는 분과 우편번호 칸. 칸에는 결혼식 날짜(연월일 여섯 자리)를 적는다
  ctx.textAlign = 'right'
  ctx.fillStyle = l.ink
  fitText(ctx, t.to, 48 * u, b.w * 0.8)
  ctx.fillText(t.to, b.w - 26 * u, b.h - 66 * u)
  const digits = t.date.slice(2).replace(/-/g, '')
  ctx.textAlign = 'center'
  ctx.font = `500 ${14 * u}px ${l.type}`
  ctx.strokeStyle = `${l.ink}cc`
  ctx.lineWidth = 0.9 * u
  for (let i = 0; i < 6; i++) {
    const x = b.w - 26 * u - (6 - i) * 18 * u - (i < 3 ? 7 * u : 0)
    ctx.strokeRect(x, b.h - 43 * u, 18 * u, 21 * u)
    ctx.fillText(digits[i], x + 9 * u, b.h - 27.5 * u)
  }
  return c
}

export interface Painter {
  box: Box
  /** torn: 뜯긴 길이, lift: 띠가 더 들린 각도, fall: 다 뜯긴 띠가 떨어진 정도(0~1) */
  draw(torn: number, lift?: number, fall?: number): void
}

export function createPainter(front: HTMLCanvasElement, back: HTMLCanvasElement, text: EnvelopeText, picture: HTMLCanvasElement | null, l: Look = CLASSIC): Painter {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
  const b = envelopeBox(vw, vh)
  for (const c of [front, back]) {
    c.width = Math.round(vw * dpr)
    c.height = Math.round(vh * dpr)
    c.style.width = `${vw}px`
    c.style.height = `${vh}px`
  }
  const tex = cover(b, text, dpr, picture, l)
  const line = tearLine(b.w, 7)
  const behind = tearLine(b.w, 23)

  const edge = (ctx: CanvasRenderingContext2D, to: number, dy: number) => {
    for (let x = 0; x < to; x += STEP) ctx.lineTo(x, b.tear + lineAt(line, x) + dy)
    ctx.lineTo(to, b.tear + lineAt(line, to) + dy)
  }

  // 뜯긴 몸통: 찢긴 선 아래만 남기고 가장자리에 속살을 보인다. 미리 그려 두고 움직일 때는 붙이기만 한다
  const open = surface(b.w, b.h, dpr)
  const under = (dy: number) => {
    open.ctx.beginPath()
    open.ctx.moveTo(0, b.h)
    edge(open.ctx, b.w, dy)
    open.ctx.lineTo(b.w, b.h)
    open.ctx.closePath()
  }
  under(0)
  open.ctx.fillStyle = l.fiber
  open.ctx.fill()
  under(2.6)
  open.ctx.clip()
  open.ctx.drawImage(tex, 0, 0, b.w, b.h)

  // 띠: 겉면의 위쪽을 찢긴 선까지 잘라 낸 것. 아래쪽에 종이 속살이 보인다
  const PAD = 8
  const strip = surface(b.w, b.tear + PAD, dpr)
  const cut = (dy: number) => {
    strip.ctx.beginPath()
    strip.ctx.moveTo(0, 0)
    edge(strip.ctx, b.w, dy)
    strip.ctx.lineTo(b.w, 0)
    strip.ctx.closePath()
  }
  cut(1.5)
  strip.ctx.fillStyle = l.fiber
  strip.ctx.fill()
  cut(-1)
  strip.ctx.clip()
  strip.ctx.drawImage(tex, 0, 0, b.w, b.h)

  // 뒷면: 그림자와 안감
  const k = back.getContext('2d')!
  const [ox, oy] = [Math.round(b.x * dpr), Math.round(b.y * dpr)]
  k.setTransform(dpr, 0, 0, dpr, ox, oy)
  k.save()
  k.shadowColor = 'rgba(25,28,24,.42)'
  k.shadowBlur = 26 * dpr
  k.shadowOffsetY = 12 * dpr
  k.fillStyle = l.cover
  k.fillRect(3, b.tear + 14, b.w - 6, b.h - b.tear - 16)
  k.restore()
  k.beginPath()
  // 옆과 아래는 겉면보다 조금 안쪽에 두어 테두리로 미색이 새어 보이지 않게 한다
  k.moveTo(1, b.h - 2)
  for (let x = 1; x <= b.w - 1; x += STEP) k.lineTo(x, b.tear - 9 + lineAt(behind, x) * 1.3)
  k.lineTo(b.w - 1, b.tear - 9 + lineAt(behind, b.w) * 1.3)
  k.lineTo(b.w - 1, b.h - 2)
  k.closePath()
  k.fillStyle = l.ink
  k.fill()
  k.clip()
  // 안감: 미색 바탕에 가는 물결선을 겹친 무늬
  k.strokeStyle = l.cover
  k.lineWidth = 0.55
  for (let n = 0; n < b.h / 4; n++) {
    k.beginPath()
    for (let x = 0; x <= b.w; x += 3) k.lineTo(x, b.tear - 22 + n * 4 + Math.sin(x / 9 + n * 0.9) * 4.5)
    k.stroke()
  }

  const f = front.getContext('2d')!
  return {
    box: b,
    draw(torn, lift = 0, fall = 0) {
      f.setTransform(1, 0, 0, 1, 0, 0)
      f.clearRect(0, 0, front.width, front.height)
      // 몸통: 뜯긴 곳까지는 뜯긴 그림, 그 뒤는 온전한 그림. 화소 단위로 잘라 붙여 이음매에 배경이 비치지 않는다
      const { width, height } = tex
      const at = Math.min(width, Math.round(torn * dpr))
      f.translate(ox, oy)
      if (at > 0) f.drawImage(open.c, 0, 0, at, height, 0, 0, at, height)
      if (at < width) f.drawImage(tex, at, 0, width - at, height, at, 0, width - at, height)
      f.scale(dpr, dpr)

      if (torn <= 0 || fall >= 1) return
      f.save()
      if (fall > 0) {
        // 살짝 튀어 올랐다가 화면 아래로 떨어진다
        f.translate(-40 * fall, (vh - b.y + b.w) * fall * fall - 110 * fall)
        f.rotate(-0.35 * fall)
      }
      const h = b.tear + PAD
      for (const c of curl(torn, liftFor(torn, b.w) + lift)) {
        const len = Math.min(STEP, torn - c.s)
        const sx = torn - c.s - len
        f.save()
        f.translate(torn - c.dx, b.tear - c.dy)
        f.rotate(c.angle)
        // 조각 사이에 틈이 보이지 않도록 조금 겹쳐 그린다
        f.drawImage(strip.c, sx * dpr, 0, (len + 0.8) * dpr, h * dpr, -len, -b.tear, len + 0.8, h)
        f.restore()
      }
      f.restore()
    },
  }
}
