import { en, type MessageKey } from './en'
import { es } from './es'

export type AppLocale = 'en' | 'es'
export type { MessageKey }

export const LANGUAGE_STORAGE_KEY = 'britton-field-language'

const catalogs: Record<AppLocale, Record<MessageKey, string>> = { en, es }

let currentLocale: AppLocale = 'en'

export function isAppLocale(value: unknown): value is AppLocale {
  return value === 'en' || value === 'es'
}

export function localeTag(locale: AppLocale = currentLocale): string {
  return locale === 'es' ? 'es-MX' : 'en-US'
}

export function getLocale(): AppLocale {
  return currentLocale
}

export function readStoredLocale(): AppLocale {
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY)
    if (isAppLocale(stored)) return stored
  } catch {
    // ignore
  }
  return 'en'
}

export function applyLocale(locale: AppLocale) {
  currentLocale = locale
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale === 'es' ? 'es-MX' : 'en'
  }
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, locale)
  } catch {
    // ignore
  }
}

export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  const table = catalogs[currentLocale] ?? en
  let value = table[key] ?? en[key] ?? key
  if (vars) {
    for (const [name, replacement] of Object.entries(vars)) {
      value = value.replaceAll(`{${name}}`, String(replacement))
    }
  }
  return value
}

export function crewStatusLabel(status: string): string {
  const key = `status.${status}` as MessageKey
  return key in en ? t(key) : status
}
