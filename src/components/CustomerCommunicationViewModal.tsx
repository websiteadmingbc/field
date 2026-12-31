import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useLocale } from '../context/LocaleContext'
import { formatShortDate, formatTime } from '../lib/utils'
import type { CustomerCommunication } from '../types'
import type { MessageKey } from '../i18n'
import { Button } from './ui/Button'

const MESSAGE_TYPE_KEYS: Record<CustomerCommunication['messageType'], MessageKey> = {
  text: 'comm.text',
  email: 'comm.email',
  phone: 'comm.phoneConversation',
  other: 'comm.other',
}

const PRIORITY_KEYS: Record<CustomerCommunication['priority'], MessageKey> = {
  low: 'comm.low',
  normal: 'comm.normal',
  high: 'comm.high',
  urgent: 'comm.urgent',
}

const VISIBILITY_KEYS: Record<CustomerCommunication['visibility'], MessageKey> = {
  all: 'comm.visibilityAll',
  supervisor: 'comm.visibilitySupervisor',
  operations: 'comm.visibilityOps',
}

export function CustomerCommunicationViewModal({
  communication,
  onClose,
}: {
  communication: CustomerCommunication | null
  onClose: () => void
}) {
  const { t } = useLocale()
  useEffect(() => {
    if (!communication) return

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)

    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [communication, onClose])

  if (!communication || typeof document === 'undefined') return null

  const c = communication

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-black/55 p-3 sm:items-center sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-comm-view-title"
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-2xl dark:border-gold-line/30"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
              {t('comm.title')}
            </p>
            <h2
              id="customer-comm-view-title"
              className="mt-1 font-display text-2xl font-bold tracking-wide text-ink"
            >
              {c.recipientName}
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              {formatShortDate(c.communicatedOn)}
              {c.communicatedAt ? ` · ${formatTime(c.communicatedAt.slice(0, 5))}` : ''}
              {' · '}
              {t(PRIORITY_KEYS[c.priority])}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-ink-muted hover:bg-surface hover:text-ink"
            aria-label={t('common.close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 pb-5">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                {t('comm.sender')}
              </dt>
              <dd className="mt-1 text-ink">{c.senderName}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                {t('comm.type')}
              </dt>
              <dd className="mt-1 text-ink">{t(MESSAGE_TYPE_KEYS[c.messageType])}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                {t('comm.device')}
              </dt>
              <dd className="mt-1 text-ink">{c.deviceType || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                {t('comm.visibility')}
              </dt>
              <dd className="mt-1 text-ink">{t(VISIBILITY_KEYS[c.visibility])}</dd>
            </div>
          </dl>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
              {t('comm.message')}
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink">{c.body}</p>
          </div>

          <div className="flex justify-end pt-1">
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.close')}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
