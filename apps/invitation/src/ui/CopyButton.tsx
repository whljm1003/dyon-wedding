import { useEffect, useState } from 'react'
import { copyText } from '../lib/links'

export function CopyButton({ text, label, className = 'button' }: { text: string; label: string; className?: string }) {
  const [result, setResult] = useState('')
  useEffect(() => {
    if (!result) return
    const t = setTimeout(() => setResult(''), 2000)
    return () => clearTimeout(t)
  }, [result])
  return (
    <button type="button" className={className} onClick={async () => setResult((await copyText(text)) ? '복사했어요' : '복사하지 못했어요')}>
      <span aria-live="polite">{result || label}</span>
    </button>
  )
}
