import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  applyLocale,
  isAppLocale,
  readStoredLocale,
  t,
  type AppLocale,
  type MessageKey,
} from '../i18n'
import { getSupabase } from '../lib/supabase/client'
import { useAuth } from './AuthContext'

interface LocaleContextValue {
  locale: AppLocale
  setLocale: (locale: AppLocale) => void
  t: (key: MessageKey, vars?: Record<string, string | number>) => string
}

const LocaleContext = createContext<LocaleContextValue | null>(null)

function localeFromMetadata(value: unknown): AppLocale | null {
  return isAppLocale(value) ? value : null
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const [locale, setLocaleState] = useState<AppLocale>(() => {
    if (typeof window === 'undefined') return 'en'
    const initial = readStoredLocale()
    applyLocale(initial)
    return initial
  })

  useEffect(() => {
    applyLocale(locale)
  }, [locale])

  useEffect(() => {
    const fromAccount = localeFromMetadata(session?.user.user_metadata?.preferred_language)
    if (fromAccount && fromAccount !== locale) {
      setLocaleState(fromAccount)
    }
    // Apply the signed-in person's saved language when the session appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id, session?.user.user_metadata?.preferred_language])

  const setLocale = useCallback(
    (next: AppLocale) => {
      setLocaleState(next)
      applyLocale(next)
      const supabase = getSupabase()
      if (supabase && session?.user) {
        void supabase.auth.updateUser({ data: { preferred_language: next } })
      }
    },
    [session?.user],
  )

  const translate = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => t(key, vars),
    // Re-create when locale changes so consumers re-render with new copy.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale],
  )

  const value = useMemo(
    () => ({ locale, setLocale, t: translate }),
    [locale, setLocale, translate],
  )

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext)
  if (!ctx) throw new Error('useLocale must be used within LocaleProvider')
  return ctx
}
