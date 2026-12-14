import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, get, post } from './api.js'

const SessionContext = createContext(null)

export function SessionProvider({ children }) {
  const [user, setUser] = useState(null)
  const [store, setStore] = useState(null)
  const [partner, setPartner] = useState(null)
  const [cartCount, setCartCount] = useState(0)
  const [bootstrap, setBootstrap] = useState(null)
  const [ready, setReady] = useState(false)
  const [location, setLocation] = useState(() => {
    try { return JSON.parse(localStorage.getItem('nl_location') || 'null') } catch { return null }
  })
  const [toast, setToast] = useState(null)

  const apply = useCallback((payload) => {
    setUser(payload?.user ?? null)
    setStore(payload?.store ?? null)
    setPartner(payload?.partner ?? null)
    setCartCount(payload?.cart_count ?? 0)
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const [me, boot] = await Promise.all([get('/auth/me'), get('/bootstrap')])
        if (!alive) return
        apply(me)
        setBootstrap(boot)
        const saved = localStorage.getItem('nl_location')
        if (!saved && boot.country) {
          const city = boot.cities.find((c) => c.id === me?.user?.city_id)
            || boot.cities.find((c) => /niamey/i.test(c.name))
            || boot.cities[0]
          const next = { country: boot.country.code, city_id: city?.id ?? null, city: city?.name ?? null, neighborhood_id: null }
          setLocation(next)
          localStorage.setItem('nl_location', JSON.stringify(next))
        }
      } catch {
        /* offline or server starting */
      } finally {
        if (alive) setReady(true)
      }
    })()
    return () => { alive = false }
  }, [apply])

  const chooseLocation = useCallback((next) => {
    setLocation(next)
    localStorage.setItem('nl_location', JSON.stringify(next))
  }, [])

  const showToast = useCallback((message, tone = 'success') => {
    setToast({ message, tone, id: Date.now() })
    setTimeout(() => setToast(null), 3600)
  }, [])

  const login = useCallback(async (identifier, password) => {
    const payload = await post('/auth/login', { identifier, password })
    apply(payload)
    return payload
  }, [apply])

  const register = useCallback(async (body) => {
    const payload = await post('/auth/register', body)
    apply(payload)
    return payload
  }, [apply])

  const logout = useCallback(async () => {
    await post('/auth/logout', {})
    apply({ user: null })
  }, [apply])

  const refresh = useCallback(async () => {
    const me = await get('/auth/me')
    apply(me)
    return me
  }, [apply])

  const setCart = useCallback((payload) => {
    const count = (payload?.items || []).reduce((sum, i) => sum + i.quantity, 0)
    setCartCount(count)
  }, [])

  const value = useMemo(() => ({
    user, store, partner, cartCount, setCartCount, setCart, bootstrap, ready, location,
    chooseLocation, login, register, logout, refresh, apply, toast, showToast,
    categories: bootstrap?.categories ?? [],
    cities: bootstrap?.cities ?? [],
    country: bootstrap?.country ?? null,
    settings: bootstrap?.settings ?? {},
    paymentMethods: bootstrap?.payment_methods ?? []
  }), [user, store, partner, cartCount, setCart, bootstrap, ready, location, chooseLocation,
    login, register, logout, refresh, apply, toast, showToast])

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export const useSession = () => useContext(SessionContext)

export const money = (value, currency = 'XOF') => {
  const amount = Number(value || 0)
  const formatted = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount)
  return currency === 'XOF' ? `${formatted} FCFA` : `${formatted} ${currency}`
}
