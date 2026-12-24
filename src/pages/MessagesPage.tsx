import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Archive, ArchiveRestore, MessageSquare, Pencil, Plus, Users } from 'lucide-react'
import { MessageAlertsCard } from '../components/messages/MessageAlertsCard'
import { MessageNotificationSettings } from '../components/messages/MessageNotificationSettings'
import { MessageThread } from '../components/messages/MessageThread'
import { OnlineDot } from '../components/OnlineDot'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { SearchInput } from '../components/ui/SearchInput'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useMessaging, type ConversationSummary } from '../context/MessagingContext'
import { usePresence } from '../context/PresenceContext'
import { cn, formatDateTime, messagePreview } from '../lib/utils'

function kindLabel(kind: ConversationSummary['kind']): string {
  if (kind === 'group') return 'Group'
  if (kind === 'job') return 'Job'
  return 'Direct'
}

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
    openGroupChat,
    createGroupChat,
    renameGroupChat,
    setArchived,
  } = useMessaging()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [composing, setComposing] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [peopleQuery, setPeopleQuery] = useState('')
  const [opening, setOpening] = useState(false)
  const [openError, setOpenError] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const [groupName, setGroupName] = useState('')
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([])
  const [renaming, setRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [renameSaving, setRenameSaving] = useState(false)

  const selectedId = params.get('c')
  const withUser = params.get('with')
  const withJob = params.get('job')
  const withGroup = params.get('group')

  useEffect(() => {
    if (!withUser && !withJob && !withGroup) return
    let cancelled = false
    setOpening(true)
    setOpenError(null)
    const run = withUser
      ? openDirect(withUser)
      : withJob
        ? openJobChat(withJob)
        : openGroupChat()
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
  }, [withUser, withJob, withGroup])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return conversations.filter((conversation) => {
      if (showArchived ? !conversation.archived : conversation.archived) return false
      if (!q) return true
      return `${conversation.title} ${conversation.subtitle} ${conversation.audience} ${messagePreview(conversation.lastMessage)}`
        .toLowerCase()
        .includes(q)
    })
  }, [conversations, query, showArchived])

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
  const archivedCount = conversations.filter((conversation) => conversation.archived).length
  const canArchiveSelected = Boolean(
    selected &&
      currentUser?.id &&
      (selected.kind === 'job' || selected.createdBy === currentUser.id),
  )
  const canRenameSelected = Boolean(
    selected &&
      currentUser?.id &&
      selected.kind === 'group' &&
      selected.createdBy === currentUser.id &&
      selected.title.trim().toLowerCase() !== 'everyone',
  )

  useEffect(() => {
    setRenaming(false)
    setRenameValue('')
    setRenameSaving(false)
  }, [selectedId])

  function toggleGroupMember(userId: string) {
    setGroupMemberIds((current) =>
      current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId],
    )
  }

  async function startDirect(userId: string) {
    setOpening(true)
    setOpenError(null)
    try {
      const id = await openDirect(userId)
      setComposing(false)
      setShowArchived(false)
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
      setShowArchived(false)
      setParams({ c: id })
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : 'Could not open that job chat')
    } finally {
      setOpening(false)
    }
  }

  async function startNamedGroup() {
    setOpening(true)
    setOpenError(null)
    try {
      const id = await createGroupChat(groupName, groupMemberIds)
      setComposing(false)
      setShowArchived(false)
      setGroupName('')
      setGroupMemberIds([])
      setParams({ c: id })
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : 'Could not create that group chat')
    } finally {
      setOpening(false)
    }
  }

  async function saveRename() {
    if (!selected) return
    const nextTitle = renameValue.trim()
    if (!nextTitle) {
      setOpenError('Name the group chat')
      return
    }
    setRenameSaving(true)
    setOpenError(null)
    try {
      await renameGroupChat(selected.id, nextTitle)
      setRenaming(false)
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : 'Could not rename that group chat')
    } finally {
      setRenameSaving(false)
    }
  }

  async function toggleArchive(conversation: ConversationSummary) {
    setArchiving(true)
    setOpenError(null)
    try {
      await setArchived(conversation.id, !conversation.archived)
      if (!conversation.archived) {
        setParams({})
        setShowArchived(false)
      } else {
        setShowArchived(false)
      }
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : 'Could not update that conversation')
    } finally {
      setArchiving(false)
    }
  }

  const threadEmptyLabel = selected
    ? selected.kind === 'group'
      ? `No messages yet in ${selected.title}.`
      : selected.kind === 'job'
        ? 'No job chat messages yet. Everyone who can open this job can read and reply.'
        : `No messages yet. Only you and ${selected.title} can see this thread.`
    : 'No messages yet. Send the first one.'

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-4 lg:gap-6">
      <header className="flex shrink-0 items-center justify-between gap-3 animate-fade-up lg:items-end">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Messages</h1>
          <p className="mt-1 hidden text-ink-muted lg:block">
            Start a group chat, message one person, or open a job chat.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          className="shrink-0"
          onClick={() => {
            setSettingsOpen(false)
            setComposing((open) => !open)
          }}
        >
          <Plus className="h-4 w-4" />
          New
        </Button>
      </header>

      {(error || openError) && (
        <Card className="shrink-0 p-4 text-sm text-ink-muted">{error ?? openError}</Card>
      )}

      {!selectedId && !composing && !settingsOpen && (
        <MessageAlertsCard onOpenSettings={() => setSettingsOpen(true)} />
      )}

      {settingsOpen && (
        <MessageNotificationSettings onClose={() => setSettingsOpen(false)} />
      )}

      {composing && (
        <Card className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5 animate-fade-up">
          <div className="rounded-md border border-border p-4">
            <p className="text-sm font-semibold text-ink">Group chat</p>
            <p className="mt-1 text-xs text-ink-muted">
              Name the group, choose people, and start a shared thread. The created date and time
              stay with the conversation.
            </p>
            <label className="mt-3 block">
              <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Group name
              </span>
              <input
                value={groupName}
                onChange={(event) => setGroupName(event.target.value)}
                maxLength={80}
                placeholder="Example: Locust punch list"
                className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-gold-line focus:ring-2 focus:ring-teal-soft"
              />
            </label>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink-muted">
              People in this group
            </p>
            <ul className="mt-2 space-y-1">
              {people.map((person) => {
                const checked = groupMemberIds.includes(person.id)
                return (
                  <li key={person.id}>
                    <label className="flex w-full cursor-pointer items-center justify-between rounded-md px-3 py-2 hover:bg-teal-soft/40">
                      <span className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleGroupMember(person.id)}
                          className="h-4 w-4 rounded border-border"
                        />
                        <span>
                          <span className="block text-sm font-semibold text-ink">{person.name}</span>
                          <span className="text-xs text-ink-muted">{person.role}</span>
                        </span>
                      </span>
                      {isOffice && <OnlineDot online={isOnline(person.id)} />}
                    </label>
                  </li>
                )
              })}
            </ul>
            <Button
              type="button"
              className="mt-3"
              disabled={opening || !groupName.trim() || groupMemberIds.length === 0}
              onClick={() => void startNamedGroup()}
            >
              <Users className="h-4 w-4" />
              Create group chat
            </Button>
          </div>

          <div>
            <p className="text-sm font-semibold text-ink">Team members</p>
            <p className="mt-1 text-xs text-ink-muted">
              A private direct message. Only the two of you can see it.
            </p>
            <div className="mt-2">
              <SearchInput
                value={peopleQuery}
                onChange={setPeopleQuery}
                placeholder="Search crew…"
              />
            </div>
            <ul className="mt-3 space-y-1">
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
                      <span className="text-xs text-ink-muted">Direct · {person.role}</span>
                    </span>
                    {isOffice && <OnlineDot online={isOnline(person.id)} />}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-sm font-semibold text-ink">Message a job crew</p>
            <p className="mt-1 text-xs text-ink-muted">
              Opens that job’s chat. Everyone who can open the job can read and reply.
            </p>
            <ul className="mt-2 space-y-1">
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
                      <span className="text-xs text-ink-muted">{job.jobNumber} · Job chat</span>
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
          'grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-clip rounded-md border border-border bg-surface-raised lg:grid-cols-[20rem_1fr]',
          (composing || settingsOpen) && 'hidden',
        )}
      >
        <aside
          className={cn(
            'min-h-0 min-w-0 flex-col border-border lg:flex lg:border-r',
            selectedId ? 'hidden lg:flex' : 'flex',
          )}
        >
          <div className="shrink-0 space-y-2 border-b border-border p-3">
            <SearchInput value={query} onChange={setQuery} placeholder="Search messages…" />
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setShowArchived(false)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-semibold uppercase tracking-wide',
                  !showArchived ? 'bg-teal-fill text-on-teal' : 'text-ink-muted hover:bg-surface',
                )}
              >
                Inbox
              </button>
              <button
                type="button"
                onClick={() => setShowArchived(true)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-semibold uppercase tracking-wide',
                  showArchived ? 'bg-teal-fill text-on-teal' : 'text-ink-muted hover:bg-surface',
                )}
              >
                Archived{archivedCount > 0 ? ` · ${archivedCount}` : ''}
              </button>
            </div>
          </div>
          {!ready ? (
            <p className="px-4 py-8 text-sm text-ink-muted">Loading conversations…</p>
          ) : visible.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={<MessageSquare className="h-6 w-6" />}
                title={showArchived ? 'No archived conversations' : 'No conversations yet'}
                description={
                  showArchived
                    ? 'Archived threads stay here until they are restored, or a new message arrives.'
                    : 'Start a group chat, message one person, or open a job chat.'
                }
              />
            </div>
          ) : (
            <ul className="min-h-0 min-w-0 flex-1 divide-y divide-border overflow-y-auto">
              {visible.map((conversation) => (
                <li key={conversation.id} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setParams({ c: conversation.id })}
                    className={cn(
                      'flex w-full min-w-0 flex-col gap-1 px-4 py-3 text-left transition hover:bg-teal-soft/30',
                      selectedId === conversation.id && 'bg-teal-soft/40',
                      conversation.unreadCount > 0 && 'bg-teal-soft/20',
                    )}
                  >
                    <div className="flex min-w-0 items-center justify-between gap-2">
                      <p
                        className={cn(
                          'min-w-0 flex-1 truncate text-sm text-ink',
                          conversation.unreadCount > 0 ? 'font-bold' : 'font-semibold',
                        )}
                      >
                        {conversation.title}
                      </p>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded-full border border-border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink-muted">
                          {kindLabel(conversation.kind)}
                        </span>
                        {conversation.unreadCount > 0 && (
                          <span className="rounded-full bg-teal-fill px-2 py-0.5 text-[10px] font-bold text-on-teal">
                            {conversation.unreadCount}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="flex min-w-0 items-center justify-between gap-2">
                      <p className="min-w-0 flex-1 truncate text-xs text-ink-muted">
                        {messagePreview(conversation.lastMessage) || conversation.subtitle}
                      </p>
                      {isOffice && conversation.otherUserId && (
                        <OnlineDot online={isOnline(conversation.otherUserId)} label={false} />
                      )}
                    </div>
                    <p className="truncate text-[11px] text-ink-subtle">{conversation.audience}</p>
                    <p className="text-[11px] text-ink-subtle">
                      {conversation.kind === 'group'
                        ? `Created ${formatDateTime(conversation.createdAt)}`
                        : formatDateTime(
                            conversation.lastMessage?.createdAt ?? conversation.updatedAt,
                          )}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section
          className={cn(
            'min-h-0 flex-col overflow-clip',
            selectedId ? 'flex' : 'hidden lg:flex',
          )}
        >
          {selected && (
            <div className="flex shrink-0 flex-col gap-3 border-b border-border px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                {renaming ? (
                  <form
                    className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void saveRename()
                    }}
                  >
                    <input
                      value={renameValue}
                      onChange={(event) => setRenameValue(event.target.value)}
                      maxLength={80}
                      autoFocus
                      aria-label="Group name"
                      className="w-full min-w-0 rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-semibold text-ink outline-none focus:border-gold-line focus:ring-2 focus:ring-teal-soft sm:flex-1"
                    />
                    <div className="flex items-center gap-2">
                      <Button type="submit" size="sm" disabled={renameSaving || !renameValue.trim()}>
                        Save
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={renameSaving}
                        onClick={() => {
                          setRenaming(false)
                          setRenameValue('')
                          setOpenError(null)
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink">{selected.title}</p>
                    {canRenameSelected && (
                      <button
                        type="button"
                        aria-label="Rename group"
                        className="rounded-md p-1 text-ink-muted hover:bg-surface hover:text-ink"
                        onClick={() => {
                          setRenameValue(selected.title)
                          setRenaming(true)
                          setOpenError(null)
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                    <span className="rounded-full border border-border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink-muted">
                      {kindLabel(selected.kind)}
                    </span>
                  </div>
                )}
                <p className="text-xs text-ink-muted">{selected.audience}</p>
                <p className="mt-1 text-[11px] text-ink-subtle">
                  {selected.kind === 'group' ? 'Created ' : 'Started '}
                  {formatDateTime(selected.createdAt)}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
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
                {canArchiveSelected && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={archiving}
                    onClick={() => void toggleArchive(selected)}
                  >
                    {selected.archived ? (
                      <>
                        <ArchiveRestore className="h-4 w-4" />
                        Restore
                      </>
                    ) : (
                      <>
                        <Archive className="h-4 w-4" />
                        Archive
                      </>
                    )}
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
          <div className="flex min-h-0 flex-1 flex-col">
            <MessageThread conversationId={selectedId} emptyLabel={threadEmptyLabel} />
          </div>
        </section>
      </div>
    </div>
  )
}
