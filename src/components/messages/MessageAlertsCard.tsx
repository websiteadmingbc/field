import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { useAuth } from '../../context/AuthContext'
import { useLocale } from '../../context/LocaleContext'
import {
  disableMessagePush,
  enableMessagePush,
  getPushSupport,
  isIosDevice,
  type PushSupport,
} from '../../lib/push'

export function MessageAlertsCard({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { configured, session } = useAuth()
  const { t } = useLocale()
  const [support, setSupport] = useState<PushSupport | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!configured || !session) return
    let cancelled = false
    void getPushSupport()
      .then((next) => {
        if (!cancelled) setSupport(next)
      })
      .catch(() => {
        if (!cancelled) setSupport('unsupported')
      })
    return () => {
      cancelled = true
    }
  }, [configured, session])

  if (!configured || !session || !support) return null

  async function refresh() {
    setSupport(await getPushSupport())
  }

  async function enable() {
    setBusy(true)
    setError(null)
    try {
      await enableMessagePush()
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('alerts.enableFailed'))
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  async function disable() {
    setBusy(true)
    setError(null)
    try {
      await disableMessagePush()
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('alerts.disableFailed'))
    } finally {
      setBusy(false)
    }
  }

  const helper =
    support === 'needs-home-screen'
      ? t('alerts.homeScreen')
      : support === 'denied'
        ? isIosDevice()
          ? t('alerts.deniedIos')
          : t('alerts.deniedBrowser')
        : null

  return (
    <Card className="shrink-0 px-4 py-2.5 animate-fade-up">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Bell className="h-4 w-4 shrink-0 text-teal" />
          {t('alerts.title')}
        </p>
        {support === 'ready' && (
          <Button type="button" size="sm" className="shrink-0" disabled={busy} onClick={() => void enable()}>
            {t('alerts.enable')}
          </Button>
        )}
        {support === 'subscribed' && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="shrink-0"
            disabled={busy}
            onClick={() => void disable()}
          >
            {t('alerts.turnOff')}
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" className="shrink-0" onClick={onOpenSettings}>
          {t('alerts.hours')}
        </Button>
      </div>
      {helper && <p className="mt-1.5 text-right text-sm text-ink-muted">{helper}</p>}
      {error && <p className="mt-2 text-right text-sm text-rose">{error}</p>}
    </Card>
  )
}
