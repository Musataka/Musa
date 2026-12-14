import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { strings } from './strings.js'

export const LOCALES = ['ha', 'fr']
const COLUMN = { ha: 0, fr: 1 }

const dictionaries = Object.fromEntries(
  LOCALES.map((locale) => [locale, Object.fromEntries(Object.entries(strings).map(([key, values]) => [key, values[COLUMN[locale]]]))])
)

const I18nContext = createContext(null)

export function I18nProvider({ children }) {
  const [locale, setLocaleState] = useState(() => {
    const saved = localStorage.getItem('nl_locale')
    return LOCALES.includes(saved) ? saved : 'ha'
  })

  useEffect(() => {
    localStorage.setItem('nl_locale', locale)
    document.documentElement.lang = locale
  }, [locale])

  const t = useCallback((key, vars) => {
    let text = dictionaries[locale]?.[key] ?? dictionaries.ha[key] ?? key
    if (vars) {
      for (const [name, value] of Object.entries(vars)) {
        text = text.split(`{${name}}`).join(String(value))
      }
    }
    return text
  }, [locale])

  const setLocale = useCallback((next) => {
    if (LOCALES.includes(next)) setLocaleState(next)
  }, [])

  const value = useMemo(() => ({ locale, setLocale, t, locales: LOCALES }), [locale, setLocale, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export const useI18n = () => useContext(I18nContext)
