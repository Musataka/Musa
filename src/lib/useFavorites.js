import { useCallback, useEffect, useState } from 'react'
import { get, post } from './api.js'
import { useSession } from './session.jsx'

export function useFavorites() {
  const { user, showToast } = useSession()
  const [ids, setIds] = useState(() => new Set())

  useEffect(() => {
    if (!user) { setIds(new Set()); return }
    get('/favorites')
      .then((data) => setIds(new Set(data.items.map((item) => item.id))))
      .catch(() => {})
  }, [user])

  const toggle = useCallback(async (product) => {
    if (!user) return false
    try {
      const result = await post(`/favorites/${product.id}`, {})
      setIds((prev) => {
        const next = new Set(prev)
        if (result.favorite) next.add(product.id)
        else next.delete(product.id)
        return next
      })
      return result.favorite
    } catch {
      showToast('—', 'error')
      return false
    }
  }, [user, showToast])

  return { ids, toggle }
}
