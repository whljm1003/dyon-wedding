import { useState } from 'react'
import type { Content } from '../lib/content'
import { parseVideo } from '../lib/links'

/** 동영상. 재생을 눌러야 플레이어를 불러와서, 보지 않는 하객은 데이터를 쓰지 않는다. */
export function Film({ video: { url, title } }: { video: Content['video'] }) {
  const [playing, setPlaying] = useState(false)
  const v = parseVideo(url)
  if (!v) return null
  const name = title || '두 사람의 영상'
  const embed = v.kind === 'youtube' ? `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&playsinline=1&rel=0`
    : v.kind === 'vimeo' ? `https://player.vimeo.com/video/${v.id}?autoplay=1` : ''
  return (
    <section className="film">
      <h2>{name}</h2>
      <div className={v.kind !== 'file' && v.tall ? 'screen screen-tall' : 'screen'}>
        {playing ? (
          v.kind === 'file'
            ? <video src={v.url} controls autoPlay playsInline />
            : <iframe src={embed} title={name} allow="autoplay; fullscreen; picture-in-picture; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} aria-label={`${name} 재생`}>
            {v.kind === 'youtube' && <img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" loading="lazy" />}
            {v.kind === 'file' && <video src={`${v.url}#t=0.1`} preload="metadata" muted playsInline tabIndex={-1} />}
            <svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="35" /><path d="M29 23.5v25L50 36z" /></svg>
          </button>
        )}
      </div>
    </section>
  )
}
