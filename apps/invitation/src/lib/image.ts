/**
 * 사진을 올리기 전에 휴대폰에서 줄인다. 큰 사진과 작은 미리보기를 함께 만든다.
 * Firestore 문서 하나가 1MiB를 넘지 못해 큰 사진은 780KB 아래로 맞춘다.
 */
export interface Prepared { full: Uint8Array; thumb: Uint8Array; w: number; h: number }

export const FULL_LIMIT = 780_000
const THUMB_LIMIT = 90_000

async function decode(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.src = url
  try {
    await img.decode()
    return img
  } catch {
    throw new Error('이 휴대폰에서 읽을 수 없는 사진 형식이에요. JPG나 PNG로 바꿔서 올려 주세요.')
  } finally {
    // 그리는 동안에는 원본 주소가 살아 있어야 해서 조금 뒤에 정리한다
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }
}

export const fit = (w: number, h: number, max: number) => {
  const k = Math.min(1, max / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }
}

async function encode(img: HTMLImageElement, max: number, limit: number) {
  for (let side = max; side >= max / 4; side = Math.round(side * 0.8)) {
    const { w, h } = fit(img.naturalWidth, img.naturalHeight, side)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) break
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, w, h)
    for (const q of [0.86, 0.78, 0.68]) {
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', q))
      if (blob && blob.size <= limit) return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h }
    }
  }
  throw new Error('사진을 줄이지 못했어요. 다른 사진으로 다시 해 주세요.')
}

export async function prepare(file: Blob): Promise<Prepared> {
  const img = await decode(file)
  const full = await encode(img, 2048, FULL_LIMIT)
  const thumb = await encode(img, 480, THUMB_LIMIT)
  return { full: full.bytes, thumb: thumb.bytes, w: full.w, h: full.h }
}
