import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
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

export function MessageAlertsCard({ onOpenSettings }: { onOpenSettings: () => void }) {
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

  const helper =
    support === 'needs-home-screen'
      ? 'On iPhone, add Britton Field to the Home Screen, open that icon, then turn alerts on.'
      : support === 'denied'
        ? isIosDevice()
          ? 'Notifications are blocked. Open Settings → Notifications → Britton Field and allow alerts.'
          : 'Notifications are blocked in this browser. Allow them for Britton Field, then reload.'
        : null

  return (
    <Card className="shrink-0 px-4 py-2.5 animate-fade-up">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Bell className="h-4 w-4 shrink-0 text-teal" />
          Message alerts
        </p>
        {support === 'ready' && (
          <Button type="button" size="sm" className="shrink-0" disabled={busy} onClick={() => void enable()}>
            Enable alerts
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
            Turn off
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" className="shrink-0" onClick={onOpenSettings}>
          Hours
        </Button>
      </div>
      {helper && <p className="mt-1.5 text-right text-sm text-ink-muted">{helper}</p>}
      {error && <p className="mt-2 text-right text-sm text-rose">{error}</p>}
    </Card>
  )
}
