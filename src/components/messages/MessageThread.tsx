import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { FileText, Paperclip, Send, Smile, X } from 'lucide-react'
import { Button } from '../ui/Button'
import { useApp } from '../../context/AppContext'
import { useLocale } from '../../context/LocaleContext'
import { useMessaging } from '../../context/MessagingContext'
import { formatFileSize } from '../../types/documents'
import { getMessageAttachmentUrl, MESSAGE_ATTACHMENT_ACCEPT, MAX_MESSAGE_ATTACHMENTS, validateMessageFiles } from '../../lib/supabase/messaging'
import type { MessageAttachment } from '../../types'
import { cn, formatDateTime, splitEmojiText } from '../../lib/utils'
import { EmojiPicker } from './EmojiPicker'

export function MessageThread({
  conversationId,
  emptyLabel,
  compact = false,
  placeholder,
  sendLabel,
  sendAria,
  banner,
}: {
  conversationId: string | null
  emptyLabel?: string
  compact?: boolean
  placeholder?: string
  sendLabel?: string
  sendAria?: string
  banner?: ReactNode
}) {
  const { currentUser, getContact } = useApp()
  const { t } = useLocale()
  const { messagesFor, sendMessage, markRead } = useMessaging()
  const [draft, setDraft] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const draftRef = useRef<HTMLTextAreaElement>(null)
  const composerRef = useRef<HTMLFormElement>(null)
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

  useEffect(() => {
    setEmojiOpen(false)
  }, [conversationId])

  useEffect(() => {
    if (!emojiOpen) return
    function onPointerDown(event: PointerEvent) {
      if (!composerRef.current?.contains(event.target as Node)) setEmojiOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setEmojiOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [emojiOpen])

  function insertEmoji(emoji: string) {
    const field = draftRef.current
    const start = field?.selectionStart ?? draft.length
    const end = field?.selectionEnd ?? draft.length
    const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`
    if (next.length > 4000) return
    setDraft(next)
    requestAnimationFrame(() => {
      const cursor = start + emoji.length
      field?.focus()
      field?.setSelectionRange(cursor, cursor)
    })
  }

  function addFiles(list: FileList | null) {
    if (!list || list.length === 0) return
    const next = [...files, ...Array.from(list)]
    try {
      validateMessageFiles(next)
      setFiles(next)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('messages.attachFailed'))
    }
  }

  async function openAttachment(attachment: MessageAttachment) {
    if (attachment.localUrl) {
      window.open(attachment.localUrl, '_blank', 'noopener,noreferrer')
      return
    }
    setOpeningId(attachment.id)
    setError(null)
    try {
      const url = await getMessageAttachmentUrl(attachment.storagePath)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('messages.openDocFailed'))
    } finally {
      setOpeningId(null)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!conversationId || sending) return
    if (!draft.trim() && files.length === 0) return
    setSending(true)
    setError(null)
    try {
      await sendMessage(conversationId, draft, files)
      setDraft('')
      setFiles([])
      setEmojiOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('messages.sendFailed'))
    } finally {
      setSending(false)
    }
  }

  if (!conversationId) {
    return (
      <div className="flex h-full min-h-48 items-center justify-center px-4 text-sm text-ink-muted">
        {t('messages.choose')}
      </div>
    )
  }

  return (
    <div className={cn('flex min-h-0 flex-col', compact ? 'h-[28rem]' : 'h-full min-h-0 flex-1')}>
      {banner}
      <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink-muted">{emptyLabel ?? t('messages.empty')}</p>
        ) : (
          messages.map((message) => {
            const mine = message.authorId === currentUser?.id
            const author = getContact(message.authorId)
            const senderName = mine
              ? (currentUser?.name ?? t('common.you'))
              : (author?.name ?? t('common.crew'))
            return (
              <div
                key={message.id}
                className={cn('flex items-end gap-2', mine ? 'justify-end' : 'justify-start')}
              >
                {!mine && <MessageAvatar name={senderName} />}
                <div
                  className={cn(
                    'max-w-[min(85%,calc(100%-2.5rem))] rounded-2xl px-3.5 py-2.5',
                    mine
                      ? 'border border-gold-line bg-charcoal-light text-white'
                      : 'bg-surface text-ink',
                  )}
                >
                  {!mine && (
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-teal">
                      {senderName}
                    </p>
                  )}
                  {message.body && <MessageBody text={message.body} />}
                  {message.attachments.length > 0 && (
                    <div className={cn('space-y-1.5', message.body && 'mt-2')}>
                      {message.attachments.map((attachment) => (
                        <button
                          key={attachment.id}
                          type="button"
                          onClick={() => void openAttachment(attachment)}
                          disabled={openingId === attachment.id}
                          className={cn(
                            'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs',
                            mine ? 'bg-white/10 hover:bg-white/15' : 'bg-surface-raised hover:bg-surface',
                          )}
                        >
                          <FileText className="h-3.5 w-3.5 shrink-0" />
                          <span className="min-w-0 flex-1 truncate font-semibold">{attachment.fileName}</span>
                          <span className="shrink-0 opacity-70">{formatFileSize(attachment.sizeBytes)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <p
                    className={cn(
                      'mt-1 text-[11px]',
                      mine ? 'text-white/70' : 'text-ink-subtle',
                    )}
                  >
                    {formatDateTime(message.createdAt)}
                  </p>
                </div>
                {mine && <MessageAvatar name={senderName} mine />}
              </div>
            )
          })
        )}
      </div>

      <form
        ref={composerRef}
        onSubmit={(event) => void handleSubmit(event)}
        className="sticky bottom-0 z-10 shrink-0 border-t border-border bg-surface-raised p-3"
      >
        {error && <p className="mb-2 text-sm text-rose">{error}</p>}
        {emojiOpen && <EmojiPicker onPick={insertEmoji} />}
        {files.length > 0 && (
          <ul className="mb-2 flex flex-wrap gap-2">
            {files.map((file, index) => (
              <li
                key={`${file.name}-${file.size}-${index}`}
                className="flex max-w-full items-center gap-2 rounded-md border border-border bg-surface px-2 py-1 text-xs text-ink"
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-teal" />
                <span className="truncate">{file.name}</span>
                <span className="shrink-0 text-ink-subtle">{formatFileSize(file.size)}</span>
                <button
                  type="button"
                  aria-label={t('messages.removeFile', { name: file.name })}
                  onClick={() => setFiles((current) => current.filter((_, item) => item !== index))}
                  className="text-ink-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept={MESSAGE_ATTACHMENT_ACCEPT}
            multiple
            className="hidden"
            onChange={(event) => {
              addFiles(event.target.files)
              event.target.value = ''
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="md"
            className="h-11 shrink-0 px-3"
            disabled={sending || files.length >= MAX_MESSAGE_ATTACHMENTS}
            aria-label={t('messages.attach')}
            onClick={() => fileInputRef.current?.click()}
          >
            <Paperclip className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="md"
            className="h-11 shrink-0 px-3"
            disabled={sending}
            aria-label={t('messages.emoji')}
            aria-expanded={emojiOpen}
            onClick={() => setEmojiOpen((open) => !open)}
          >
            <Smile className="h-4 w-4" />
          </Button>
          <textarea
            ref={draftRef}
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
            placeholder={placeholder ?? t('messages.write')}
            className="min-h-11 min-w-0 flex-1 resize-none rounded-md border border-border bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-gold-line focus:ring-2 focus:ring-teal-soft"
          />
          <Button
            type="submit"
            size="md"
            className="h-11 shrink-0 px-4"
            disabled={(!draft.trim() && files.length === 0) || sending}
            aria-label={sendAria ?? sendLabel ?? t('messages.sendAria')}
          >
            <Send className="h-4 w-4" />
            {sendLabel ?? t('messages.send')}
          </Button>
        </div>
      </form>
    </div>
  )
}

function MessageBody({ text }: { text: string }) {
  return (
    <p className="whitespace-pre-wrap text-sm leading-relaxed">
      {splitEmojiText(text).map((part, index) =>
        part.emoji ? (
          <span key={`${part.value}-${index}`} className="text-[2em] leading-none">
            {part.value}
          </span>
        ) : (
          <span key={`${part.value}-${index}`}>{part.value}</span>
        ),
      )}
    </p>
  )
}

function MessageAvatar({ name, mine = false }: { name: string; mine?: boolean }) {
  return (
    <span
      title={name}
      aria-label={name}
      className={cn(
        'mb-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border font-display text-[11px] font-bold uppercase tracking-wide',
        mine
          ? 'border-gold-line/50 bg-teal-fill text-on-teal'
          : 'border-gold-line/40 bg-teal-soft text-teal',
      )}
    >
      {initials(name)}
    </span>
  )
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2)
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`
}
