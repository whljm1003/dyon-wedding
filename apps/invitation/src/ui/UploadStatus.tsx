import type { Failure, Progress } from './useUpload'

export function UploadStatus({ progress, failures, onRetry }: {
  progress: Progress | null
  failures: Failure[]
  onRetry: (files: File[]) => void
}) {
  return (
    <div className="upload-status" aria-live="polite">
      {progress && (
        <>
          <p>{progress.total}장 중 {progress.done + 1}번째 사진을 올리는 중입니다. 화면을 켜 두세요.</p>
          <progress max={progress.total} value={progress.done} />
        </>
      )}
      {failures.length > 0 && (
        <div className="error">
          <p>{failures.length}장을 올리지 못했습니다.</p>
          <ul>{failures.map((f, i) => <li key={i}>{f.file.name}: {f.reason}</li>)}</ul>
          <button type="button" className="button" onClick={() => onRetry(failures.map((f) => f.file))}>다시 올리기</button>
        </div>
      )}
    </div>
  )
}
