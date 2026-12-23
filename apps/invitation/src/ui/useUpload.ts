import { useEffect, useRef, useState } from 'react'
import { prepare } from '../lib/image'
import { getStore, type Photo, type Shelf } from '../lib/store'

export interface Failure { file: File; reason: string }
export interface Progress { done: number; total: number }

/** 사진을 한 장씩 줄여서 올린다. 실패한 사진은 모아 두고 나머지는 계속 올린다. */
export function useUpload(shelf: Shelf, onAdded: (p: Photo) => void) {
  const [progress, setProgress] = useState<Progress | null>(null)
  const [failures, setFailures] = useState<Failure[]>([])
  const busy = useRef(false)

  // 올리는 중에 창을 닫으려 하면 한 번 물어본다
  useEffect(() => {
    if (!progress) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [progress])

  const upload = async (files: File[], by = '') => {
    if (busy.current || !files.length) return 0
    busy.current = true
    setFailures([])
    const failed: Failure[] = []
    for (const [i, file] of files.entries()) {
      setProgress({ done: i, total: files.length })
      try {
        const small = await prepare(file)
        onAdded(await (await getStore()).addPhoto(shelf, small, by))
      } catch (e) {
        console.error(e)
        // Firebase 오류는 영어라서 하객에게 그대로 보여 주지 않는다
        const reason = e instanceof Error && !('code' in e) ? e.message : '인터넷 연결이 끊겼거나 사진 받기가 끝났습니다.'
        failed.push({ file, reason })
      }
    }
    busy.current = false
    setFailures(failed)
    setProgress(null)
    return files.length - failed.length
  }
  return { upload, progress, failures }
}
