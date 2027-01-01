import { useEffect, useRef, useState } from 'react'
import { Archive, ArchiveRestore, Lock, MessageSquare } from 'lucide-react'
import { Button } from '../ui/Button'
import { Card, SectionHeader } from '../ui/Card'
import { useLocale } from '../../context/LocaleContext'
import { useMessaging } from '../../context/MessagingContext'
import { MessageThread } from './MessageThread'

export function JobChatPanel({ jobId, jobName }: { jobId: string; jobName: string }) {
  const { t } = useLocale()
  const { openJobChat, conversations, setArchived, error } = useMessaging()
  const openJobChatRef = useRef(openJobChat)
  openJobChatRef.current = openJobChat
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [archiving, setArchiving] = useState(false)
  const conversation = conversations.find((item) => item.id === conversationId) ?? null

  useEffect(() => {
    let cancelled = false
    setConversationId(null)
    setLoadError(null)
    void openJobChatRef.current(jobId)
      .then((id) => {
        if (!cancelled) setConversationId(id)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : t('messages.jobChatOpenFailed'))
        }
      })
    return () => {
      cancelled = true
    }
  }, [jobId, t])

  async function toggleArchive() {
    if (!conversationId || !conversation) return
    setArchiving(true)
    setLoadError(null)
    try {
      await setArchived(conversationId, !conversation.archived)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t('messages.jobChatUpdateFailed'))
    } finally {
      setArchiving(false)
    }
  }

  return (
    <section className="space-y-4">
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-border bg-surface px-4 py-3"
      >
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" />
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-ink">
            {t('messages.internalOnly')}
          </p>
          <p className="mt-0.5 text-sm text-ink-muted">{t('messages.internalOnlyHint')}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeader
          title={t('messages.teamChat')}
          subtitle={t('messages.jobChatHint', { job: jobName })}
        />
        {conversation && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={archiving}
            onClick={() => void toggleArchive()}
          >
            {conversation.archived ? (
              <>
                <ArchiveRestore className="h-4 w-4" />
                {t('messages.restore')}
              </>
            ) : (
              <>
                <Archive className="h-4 w-4" />
                {t('messages.archive')}
              </>
            )}
          </Button>
        )}
      </div>
      <Card className="overflow-hidden">
        {loadError || error ? (
          <div className="flex items-start gap-3 p-5">
            <MessageSquare className="mt-0.5 h-5 w-5 text-teal" />
            <p className="text-sm text-ink-muted">{loadError ?? error}</p>
          </div>
        ) : (
          <MessageThread
            conversationId={conversationId}
            compact
            emptyLabel={t('messages.jobChatEmpty')}
            placeholder={t('messages.teamPlaceholder')}
            sendLabel={t('messages.sendToTeam')}
            sendAria={t('messages.sendToTeam')}
          />
        )}
      </Card>
    </section>
  )
}
