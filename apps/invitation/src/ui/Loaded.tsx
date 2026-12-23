import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

/** 한 번 불러와서 보여 주고, 실패하면 다시 시도할 수 있게 한다 */
export function Loaded<T>({ load, failed, children }: {
  load: () => Promise<T>
  failed: string
  children: (value: T) => ReactNode
}) {
  const [state, setState] = useState<{ value: T } | 'loading' | 'failed'>('loading')
  const loader = useRef(load)
  const run = useCallback(() => {
    let live = true
    setState('loading')
    loader.current().then(
      (value) => { if (live) setState({ value }) },
      (e) => { console.error(e); if (live) setState('failed') },
    )
    return () => { live = false }
  }, [])
  useEffect(run, [run])

  if (state === 'loading') return <p className="notice notice-late" role="status">불러오는 중</p>
  if (state === 'failed') {
    return (
      <div className="notice" role="alert">
        <p>{failed} 인터넷 연결을 확인해 주세요.</p>
        <button type="button" className="button" onClick={run}>다시 불러오기</button>
      </div>
    )
  }
  return <>{children(state.value)}</>
}
