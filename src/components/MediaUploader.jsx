import { useRef, useState } from 'react'
import { compressImage, uploadFiles } from '../lib/api.js'
import { useI18n } from '../i18n/index.jsx'
import { Icon } from './ui.jsx'

const IMAGE_LIMIT = 8 * 1024 * 1024
const VIDEO_LIMIT = 25 * 1024 * 1024

/**
 * Media uploader with browser-side compression, a progress bar, cancel and delete.
 * `items` are already-uploaded media rows ({ id, url, media_type }).
 */
export function MediaUploader({
  path, items = [], onUploaded, onDelete, multiple = true, accept = 'image/*,video/mp4,video/webm',
  extra = {}, max = 6, hint
}) {
  const { t } = useI18n()
  const inputRef = useRef(null)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const abortRef = useRef(null)

  const pick = () => inputRef.current?.click()

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []).slice(0, Math.max(1, max - items.length))
    if (!files.length) return
    setError('')

    for (const file of files) {
      const isVideo = file.type.startsWith('video/')
      if (isVideo && file.size > VIDEO_LIMIT) { setError(t('errors.file_too_large')); return }
      if (!isVideo && file.size > IMAGE_LIMIT) { setError(t('errors.file_too_large')); return }
    }

    setBusy(true)
    setProgress(0)
    try {
      const prepared = []
      for (const file of files) {
        prepared.push(file.type.startsWith('video/') ? file : await compressImage(file))
      }
      const upload = uploadFiles(path, prepared, {
        field: multiple ? 'files' : 'file',
        extra,
        onProgress: setProgress
      })
      abortRef.current = upload.abort
      const result = await upload.promise
      onUploaded?.(result)
      setProgress(100)
    } catch (err) {
      if (err.code !== 'upload_cancelled') {
        const key = `errors.${err.code}`
        const text = t(key)
        setError(text === key ? t('errors.upload_failed') : text)
      }
    } finally {
      setBusy(false)
      abortRef.current = null
      setTimeout(() => setProgress(null), 700)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className="stack-sm">
      <div className="media-grid">
        {items.map((item) => (
          <div key={item.id} className="media-item">
            {item.media_type === 'video'
              ? <video src={item.url} muted playsInline preload="metadata" />
              : <img src={item.url} alt="" loading="lazy" />}
            {onDelete && (
              <button type="button" className="media-del" aria-label={t('seller.delete_media')}
                onClick={() => onDelete(item)}>
                <Icon name="trash" size={14} />
              </button>
            )}
          </div>
        ))}
        {items.length < max && (
          <button type="button" className="media-add" onClick={pick} disabled={busy}>
            <Icon name="camera" size={20} />
            <span>{busy ? t('seller.uploading') : t('seller.add_media')}</span>
          </button>
        )}
      </div>

      <input ref={inputRef} type="file" hidden multiple={multiple} accept={accept}
        onChange={(e) => handleFiles(e.target.files)} />

      {progress !== null && (
        <div className="stack-sm">
          <div className="progress"><div className="progress-bar" style={{ width: `${progress}%` }} /></div>
          <div className="row-between">
            <span className="tiny muted">{t('seller.uploading')} {progress}%</span>
            {busy && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => abortRef.current?.()}>
                {t('seller.cancel_upload')}
              </button>
            )}
          </div>
        </div>
      )}

      {error && <div className="error-text">{error}</div>}
      {hint && <span className="help">{hint}</span>}
    </div>
  )
}
