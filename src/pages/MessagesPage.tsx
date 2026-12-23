import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { MessageSquare, Plus } from 'lucide-react'
import { MessageThread } from '../components/messages/MessageThread'
import { OnlineDot } from '../components/OnlineDot'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { SearchInput } from '../components/ui/SearchInput'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useMessaging } from '../context/MessagingContext'
import { usePresence } from '../context/PresenceContext'
import { cn, formatRelative } from '../lib/utils'

export function MessagesPage() {
  const { data, currentUser } = useApp()
  const { isOffice } = useAuth()
  const { isOnline } = usePresence()
  const {
    ready,
    error,
    conversations,
    openDirect,
    openJobChat,
  } = useMessaging()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [composing, setComposing] = useState(false)
  const [peopleQuery, setPeopleQuery] = useState('')
  const [opening, setOpening] = useState(false)
  const [openError, setOpenError] = useState<string | null>(null)

  const selectedId = params.get('c')
  const withUser = params.get('with')
  const withJob = params.get('job')

  useEffect(() => {
    if (!withUser && !withJob) return
    let cancelled = false
    setOpening(true)
    setOpenError(null)
    const run = withUser ? openDirect(withUser) : openJobChat(withJob!)
    void run
      .then((id) => {
        if (cancelled) return
        setParams({ c: id }, { replace: true })
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setOpenError(err instanceof Error ? err.message : 'Could not open that conversation')
        }
      })
      .finally(() => {
        if (!cancelled) setOpening(false)
      })
    return () => {
      cancelled = true
    }
    // Open from Team / job links once; conversation helpers change as the inbox reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [withUser, withJob])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return conversations
    return conversations.filter((conversation) =>
      `${conversation.title} ${conversation.subtitle} ${conversation.lastMessage?.body ?? ''}`
        .toLowerCase()
        .includes(q),
    )
  }, [conversations, query])

  const people = useMemo(() => {
    const q = peopleQuery.trim().toLowerCase()
    return data.contacts
      .filter((contact) => contact.isCrew && contact.id !== currentUser?.id)
      .filter((contact) => {
        if (!q) return true
        return `${contact.name} ${contact.role}`.toLowerCase().includes(q)
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [data.contacts, currentUser?.id, peopleQuery])

  const jobs = useMemo(
    () => [...data.jobs].sort((a, b) => a.name.localeCompare(b.name)),
    [data.jobs],
  )

  const selected = conversations.find((conversation) => conversation.id === selectedId) ?? null

  async function startDirect(userId: string) {
    setOpening(true)
    setOpenError(null)
    try {
      const id = await openDirect(userId)
      setComposing(false)
      setParams({ c: id })
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : 'Could not start that conversation')
    } finally {
      setOpening(false)
    }
  }

  async function startJob(jobId: string) {
    setOpening(true)
    setOpenError(null)
    try {
      const id = await openJobChat(jobId)
      setComposing(false)
      setParams({ c: id })
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : 'Could not open that job chat')
    } finally {
      setOpening(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 lg:gap-6">
      <header className="flex shrink-0 flex-wrap items-end justify-between gap-3 animate-fade-up">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Messages</h1>
          <p className="mt-1 text-ink-muted">
            Direct messages with the crew, plus a chat on each job.
          </p>
        </div>
        <Button type="button" size="sm" onClick={() => setComposing((open) => !open)}>
          <Plus className="h-4 w-4" />
          New
        </Button>
      </header>

      {(error || openError) && (
        <Card className="shrink-0 p-4 text-sm text-ink-muted">{error ?? openError}</Card>
      )}

      {composing && (
        <Card className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 animate-fade-up">
          <div>
            <p className="text-sm font-semibold text-ink">Message a person</p>
            <div className="mt-2">
              <SearchInput
                value={peopleQuery}
                onChange={setPeopleQuery}
                placeholder="Search crew…"
              />
            </div>
            <ul className="mt-3 max-h-48 space-y-1 overflow-y-auto">
              {people.map((person) => (
                <li key={person.id}>
                  <button
                    type="button"
                    disabled={opening}
                    onClick={() => void startDirect(person.id)}
                    className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left hover:bg-teal-soft/40"
                  >
                    <span>
                      <span className="block text-sm font-semibold text-ink">{person.name}</span>
                      <span className="text-xs text-ink-muted">{person.role}</span>
                    </span>
                    {isOffice && <OnlineDot online={isOnline(person.id)} />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink">Open a job chat</p>
            <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto">
              {jobs.map((job) => (
                <li key={job.id}>
                  <button
                    type="button"
                    disabled={opening}
                    onClick={() => void startJob(job.id)}
                    className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left hover:bg-teal-soft/40"
                  >
                    <span>
                      <span className="block text-sm font-semibold text-ink">{job.name}</span>
                      <span className="text-xs text-ink-muted">{job.jobNumber}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      )}

      <div
        className={cn(
          'grid min-h-0 flex-1 overflow-hidden rounded-md border border-border bg-surface-raised lg:grid-cols-[20rem_1fr]',
          composing && 'hidden',
        )}
      >
        <aside
          className={cn(
            'min-h-0 flex-col border-border lg:flex lg:border-r',
            selectedId ? 'hidden lg:flex' : 'flex',
          )}
        >
          <div className="shrink-0 border-b border-border p-3">
            <SearchInput value={query} onChange={setQuery} placeholder="Search messages…" />
          </div>
          {!ready ? (
            <p className="px-4 py-8 text-sm text-ink-muted">Loading conversations…</p>
          ) : filtered.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={<MessageSquare className="h-6 w-6" />}
                title="No conversations yet"
                description="Start a direct message or open a job chat."
              />
            </div>
          ) : (
            <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
              {filtered.map((conversation) => (
                <li key={conversation.id}>
                  <button
                    type="button"
                    onClick={() => setParams({ c: conversation.id })}
                    className={cn(
                      'flex w-full flex-col gap-1 px-4 py-3 text-left transition hover:bg-teal-soft/30',
                      selectedId === conversation.id && 'bg-teal-soft/40',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-ink">{conversation.title}</p>
                      {conversation.unreadCount > 0 && (
                        <span className="rounded-full bg-teal-fill px-2 py-0.5 text-[10px] font-bold text-on-teal">
                          {conversation.unreadCount}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs text-ink-muted">
                        {conversation.lastMessage?.body ?? conversation.subtitle}
                      </p>
                      {isOffice && conversation.otherUserId && (
                        <OnlineDot online={isOnline(conversation.otherUserId)} label={false} />
                      )}
                    </div>
                    {conversation.lastMessage && (
                      <p className="text-[11px] text-ink-subtle">
                        {formatRelative(conversation.lastMessage.createdAt)}
                      </p>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section
          className={cn(
            'min-h-0 flex-col',
            selectedId ? 'flex' : 'hidden lg:flex',
          )}
        >
          {selected && (
            <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
              <div>
                <p className="font-semibold text-ink">{selected.title}</p>
                <p className="text-xs text-ink-muted">{selected.subtitle}</p>
              </div>
              <div className="flex items-center gap-2">
                {isOffice && selected.otherUserId && (
                  <OnlineDot online={isOnline(selected.otherUserId)} />
                )}
                {selected.kind === 'job' && selected.projectId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(`/jobs/${selected.projectId}`)}
                  >
                    Open job
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="lg:hidden"
                  onClick={() => setParams({})}
                >
                  Back
                </Button>
              </div>
            </div>
          )}
          <div className="min-h-0 flex-1">
            <MessageThread conversationId={selectedId} />
          </div>
        </section>
      </div>
    </div>
  )
}
