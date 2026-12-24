import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { useAuth } from '../../context/AuthContext'
import {
  disableMessagePush,
  enableMessagePush,
  getPushSupport,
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
    <Card className="shrink-0 px-4 py-2.5 animate-fade-up">
      <div className="flex items-center justify-end gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Bell className="h-4 w-4 text-teal" />
          Message alerts
        </p>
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
      {error && <p className="mt-2 text-right text-sm text-rose">{error}</p>}
    </Card>
  )
}
