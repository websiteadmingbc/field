function trimSlash(url: string): string {
  return url.replace(/\/$/, '')
}

/** Public origin used in auth email redirects. Set VITE_APP_URL in hosted builds. */
export function getAppOrigin(): string {
  const fromEnv = import.meta.env.VITE_APP_URL?.trim()
  if (fromEnv) return trimSlash(fromEnv)
  return trimSlash(window.location.origin)
}

export function getAuthCallbackUrl(): string {
  return `${getAppOrigin()}/auth/callback`
}
