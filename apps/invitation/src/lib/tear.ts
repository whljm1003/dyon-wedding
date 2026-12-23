/** 봉투를 뜯을 때의 모양 계산. 그리기(paint.ts)와 떼어 두어 따로 시험한다. */

export const STEP = 4

/** 시드가 같으면 늘 같은 난수 (다시 그려도 찢긴 자국이 바뀌지 않게) */
export function rng(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 찢긴 선: x = i * STEP 에서 기준선으로부터 위아래로 벗어난 정도(px) */
export function tearLine(width: number, seed: number, amp = 3.2): number[] {
  const next = rng(seed)
  const out: number[] = []
  let drift = 0
  for (let i = 0; i <= Math.ceil(width / STEP); i++) {
    drift = Math.max(-amp, Math.min(amp, drift + (next() - 0.5) * amp * 0.9))
    out.push(drift + (next() - 0.5) * amp * 0.55)
  }
  return out
}

export function lineAt(line: number[], x: number) {
  const f = Math.max(0, Math.min(line.length - 1, x / STEP))
  const i = Math.floor(f)
  const a = line[i]
  const b = line[Math.min(i + 1, line.length - 1)]
  return a + (b - a) * (f - i)
}

export interface Slice {
  /** 찢는 지점에서 이 조각까지 종이를 따라 잰 거리 */
  s: number
  /** 찢는 지점에서 왼쪽으로, 위로 떨어진 거리 */
  dx: number
  dy: number
  angle: number
}

/** 뜯겨 나간 띠가 위로 말려 올라가는 모양. 길이는 유지하고 끝으로 갈수록 더 휜다. */
export function curl(torn: number, lift: number): Slice[] {
  const out: Slice[] = []
  let dx = 0
  let dy = 0
  for (let s = 0; s < torn; s += STEP) {
    const angle = lift * (1 - Math.exp(-s / 80))
    out.push({ s, dx, dy, angle })
    dx += Math.cos(angle) * STEP
    dy += Math.sin(angle) * STEP
  }
  return out
}

/** 뜯긴 길이에 따른 최대 휘는 각도(라디안) */
export const liftFor = (torn: number, width: number) => 0.45 + 0.75 * Math.min(1, torn / width)
