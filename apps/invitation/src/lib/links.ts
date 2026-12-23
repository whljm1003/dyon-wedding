const enc = encodeURIComponent

/** API 키 없이 쓸 수 있는 지도 주소만 쓴다. 휴대폰에서는 앱이 있으면 앱으로 열린다. */
export const mapLinks = (query: string) => [
  { name: '네이버 지도', url: `https://map.naver.com/p/search/${enc(query)}` },
  { name: '카카오맵', url: `https://map.kakao.com/link/search/${enc(query)}` },
  { name: '티맵 앱', url: `tmap://search?name=${enc(query)}` },
]
export const mapEmbed = (query: string) => `https://maps.google.com/maps?q=${enc(query)}&z=16&hl=ko&output=embed`

/** 관리 화면에서 잘못 붙여 넣은 주소(javascript: 등)가 링크가 되지 않게 https만 통과시킨다 */
export const safeUrl = (url: string) => (/^https:\/\/[^\s]+$/i.test(url.trim()) ? url.trim() : '')

export type Video = { kind: 'youtube' | 'vimeo'; id: string; tall: boolean } | { kind: 'file'; url: string }

/** 관리 화면에 붙여 넣은 동영상 주소를 알아본다. 모르는 주소면 null */
export function parseVideo(raw: string, here = globalThis.location?.origin): Video | null {
  let url: URL
  try { url = new URL(raw.trim()) } catch { return null }
  if (url.protocol !== 'https:' && url.origin !== here) return null
  const host = url.hostname.replace(/^(www|m)\./, '')
  const path = url.pathname.split('/').filter(Boolean)
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const id = host === 'youtu.be' ? path[0] : ['shorts', 'embed', 'live'].includes(path[0]) ? path[1] : url.searchParams.get('v')
    return id && /^[\w-]{6,20}$/.test(id) ? { kind: 'youtube', id, tall: path[0] === 'shorts' } : null
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = path.find((x) => /^\d+$/.test(x))
    return id ? { kind: 'vimeo', id, tall: false } : null
  }
  return /\.(mp4|webm|mov)$/i.test(url.pathname) ? { kind: 'file', url: url.href } : null
}

export const phoneDigits = (s: string) => s.replace(/[^\d+]/g, '')

const base = () => new URL(import.meta.env.BASE_URL, location.origin).href
export const inviteUrl = (to = '') => base() + (to.trim() ? `?to=${enc(to.trim())}` : '')
export const albumUrl = (key: string) => `${base()}album/?k=${enc(key)}`

/** 봉투에 적을 받는 사람. 홍길동 → 홍길동 님께, 김 부장님 → 김 부장님께, 할머니께 → 그대로 */
export function recipient(raw: string | null) {
  const name = (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 16)
  if (!name) return { name: '', label: '소중한 분께' }
  if (name.endsWith('께')) return { name, label: name }
  return { name, label: name.endsWith('님') ? `${name}께` : `${name} 님께` }
}

export async function copyText(s: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(s)
    return true
  } catch {
    // 오래된 앱 내 브라우저용
    const el = document.createElement('textarea')
    el.value = s
    el.style.cssText = 'position:fixed;top:0;opacity:0'
    document.body.append(el)
    el.select()
    const ok = document.execCommand('copy')
    el.remove()
    return ok
  }
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}
