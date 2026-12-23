import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Send } from 'lucide-react'
import { Button } from '../ui/Button'
import { useApp } from '../../context/AppContext'
import { useMessaging } from '../../context/MessagingContext'
import { cn, formatRelative } from '../../lib/utils'

export function MessageThread({
  conversationId,
  emptyLabel = 'No messages yet. Send the first one.',
  compact = false,
}: {
  conversationId: string | null
  emptyLabel?: string
  compact?: boolean
}) {
  const { currentUser, getContact } = useApp()
  const { messagesFor, sendMessage, markRead } = useMessaging()
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const messages = conversationId ? messagesFor(conversationId) : []

  useEffect(() => {
    if (!conversationId) return
    void markRead(conversationId)
  }, [conversationId, messages.length, markRead])

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    list.scrollTop = list.scrollHeight
  }, [messages.length, conversationId])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!conversationId || !draft.trim() || sending) return
    setSending(true)
    setError(null)
    try {
      await sendMessage(conversationId, draft)
      setDraft('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message')
    } finally {
      setSending(false)
    }
  }

  if (!conversationId) {
    return (
      <div className="flex h-full min-h-48 items-center justify-center px-4 text-sm text-ink-muted">
        Choose a conversation to start messaging.
      </div>
    )
  }

  return (
    <div className={cn('flex min-h-0 flex-col', compact ? 'h-[28rem]' : 'h-full min-h-0 flex-1')}>
      <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink-muted">{emptyLabel}</p>
        ) : (
          messages.map((message) => {
            const mine = message.authorId === currentUser?.id
            const author = getContact(message.authorId)
            return (
              <div key={message.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[85%] rounded-2xl px-3.5 py-2.5',
                    mine ? 'bg-teal-fill text-on-teal' : 'bg-surface text-ink',
                  )}
                >
                  {!mine && (
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-teal">
                      {author?.name ?? 'Crew'}
                    </p>
                  )}
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.body}</p>
                  <p
                    className={cn(
                      'mt-1 text-[11px]',
                      mine ? 'text-on-teal/70' : 'text-ink-subtle',
                    )}
                  >
                    {formatRelative(message.createdAt)}
                  </p>
                </div>
              </div>
            )
          })
        )}
      </div>

      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="sticky bottom-0 z-10 shrink-0 border-t border-border bg-surface-raised p-3"
      >
        {error && <p className="mb-2 text-sm text-rose">{error}</p>}
        <div className="flex items-center gap-2">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder="Write a message…"
            className="min-h-11 min-w-0 flex-1 resize-none rounded-md border border-border bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-gold-line focus:ring-2 focus:ring-teal-soft"
          />
          <Button
            type="submit"
            size="md"
            className="h-11 shrink-0 px-4"
            disabled={!draft.trim() || sending}
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
            Send
          </Button>
        </div>
      </form>
    </div>
  )
}
