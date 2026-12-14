export class ApiError extends Error {
  constructor(code, status, data) {
    super(code)
    this.code = code
    this.status = status
    this.data = data
  }
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(data?.error || 'request_failed', res.status, data)
  return data
}

export const get = (path) => api(path)
export const post = (path, body) => api(path, { method: 'POST', body })
export const patch = (path, body) => api(path, { method: 'PATCH', body })
export const put = (path, body) => api(path, { method: 'PUT', body })
export const del = (path) => api(path, { method: 'DELETE' })

export function qs(params) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params || {})) {
    if (value === undefined || value === null || value === '' || value === false) continue
    search.set(key, String(value))
  }
  const str = search.toString()
  return str ? `?${str}` : ''
}

/**
 * Multipart upload with progress + cancel.
 * Returns { promise, abort } so the UI can show a progress bar and a cancel button.
 */
export function uploadFiles(path, files, { field = 'files', extra = {}, onProgress } = {}) {
  const xhr = new XMLHttpRequest()
  const form = new FormData()
  for (const file of files) form.append(field, file)
  for (const [key, value] of Object.entries(extra)) form.append(key, value)

  const promise = new Promise((resolve, reject) => {
    xhr.open('POST', '/api' + path)
    xhr.withCredentials = true
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      let data = null
      try { data = JSON.parse(xhr.responseText) } catch { /* ignore */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data)
      else reject(new ApiError(data?.error || 'upload_failed', xhr.status, data))
    }
    xhr.onerror = () => reject(new ApiError('network_error', 0, null))
    xhr.onabort = () => reject(new ApiError('upload_cancelled', 0, null))
    xhr.send(form)
  })

  return { promise, abort: () => xhr.abort() }
}

/** Downscale + compress an image in the browser before it ever leaves the phone. */
export async function compressImage(file, { maxSize = 1600, quality = 0.82 } = {}) {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') return file
  if (file.size < 220 * 1024) return file
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob || blob.size >= file.size) return file
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
}
