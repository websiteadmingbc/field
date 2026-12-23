import { useEffect, useState } from 'react'
import { Bell, Share } from 'lucide-react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { useAuth } from '../../context/AuthContext'
import {
  disableMessagePush,
  enableMessagePush,
  getPushSupport,
  isIosDevice,
  type PushSupport,
} from '../../lib/push'

export function MessageAlertsCard() {
  const { configured, session } = useAuth()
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

  if (!configured || !session || !support || support === 'unsupported') return null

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
      setError(err instanceof Error ? err.message : 'Could not enable message alerts')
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
      setError(err instanceof Error ? err.message : 'Could not turn off message alerts')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="shrink-0 p-4 animate-fade-up">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Bell className="h-4 w-4 text-teal" />
            Message alerts
          </p>
          {support === 'needs-home-screen' && (
            <p className="mt-1 text-sm text-ink-muted">
              On iPhone, add Britton Field to the Home Screen first. In Safari, tap Share
              <Share className="mx-1 inline h-3.5 w-3.5 align-text-bottom" />
              then Add to Home Screen. Open the app from that icon, then turn alerts on.
            </p>
          )}
          {support === 'ready' && (
            <p className="mt-1 text-sm text-ink-muted">
              Get an iPhone notification when someone messages you, even if the app is closed.
            </p>
          )}
          {support === 'subscribed' && (
            <p className="mt-1 text-sm text-ink-muted">
              This device will notify you when a new message arrives.
            </p>
          )}
          {support === 'denied' && (
            <p className="mt-1 text-sm text-ink-muted">
              {isIosDevice()
                ? 'Notifications are blocked. On iPhone, open Settings → Notifications → Britton Field and allow alerts.'
                : 'Notifications are blocked in this browser. Allow them for Britton Field, then reload.'}
            </p>
          )}
          {error && <p className="mt-2 text-sm text-rose">{error}</p>}
        </div>
        {support === 'ready' && (
          <Button type="button" size="sm" disabled={busy} onClick={() => void enable()}>
            Enable alerts
          </Button>
        )}
        {support === 'subscribed' && (
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void disable()}>
            Turn off
          </Button>
        )}
      </div>
    </Card>
  )
}
