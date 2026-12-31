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
import { useLocale } from '../context/LocaleContext'
import { useMessaging, type ConversationSummary } from '../context/MessagingContext'
import { usePresence } from '../context/PresenceContext'
import { cn, formatDateTime, messagePreview } from '../lib/utils'
import type { MessageKey } from '../i18n'

function kindLabelKey(kind: ConversationSummary['kind']): MessageKey {
  if (kind === 'group') return 'messages.kind.group'
  if (kind === 'job') return 'messages.kind.job'
  return 'messages.kind.direct'
}

export function MessagesPage() {
  const { data, currentUser } = useApp()
  const { isOffice } = useAuth()
  const { t } = useLocale()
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
          setOpenError(err instanceof Error ? err.message : t('messages.openFailed'))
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
      setOpenError(err instanceof Error ? err.message : t('messages.startFailed'))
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
      setOpenError(err instanceof Error ? err.message : t('messages.jobOpenFailed'))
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
      setOpenError(err instanceof Error ? err.message : t('messages.groupCreateFailed'))
    } finally {
      setOpening(false)
    }
  }

  async function saveRename() {
    if (!selected) return
    const nextTitle = renameValue.trim()
    if (!nextTitle) {
      setOpenError(t('messages.nameGroup'))
      return
    }
    setRenameSaving(true)
    setOpenError(null)
    try {
      await renameGroupChat(selected.id, nextTitle)
      setRenaming(false)
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : t('messages.renameFailed'))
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
      setOpenError(err instanceof Error ? err.message : t('messages.updateFailed'))
    } finally {
      setArchiving(false)
    }
  }

  const threadEmptyLabel = selected
    ? selected.kind === 'group'
      ? t('messages.emptyGroup', { title: selected.title })
      : selected.kind === 'job'
        ? t('messages.emptyJob')
        : t('messages.emptyDirect', { title: selected.title })
    : t('messages.empty')

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-4 lg:gap-6">
      <header className="flex shrink-0 items-center justify-between gap-3 animate-fade-up lg:items-end">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">{t('messages.title')}</h1>
          <p className="mt-1 hidden text-ink-muted lg:block">{t('messages.subtitle')}</p>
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
          {t('messages.new')}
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
            <p className="text-sm font-semibold text-ink">{t('messages.groupChat')}</p>
            <p className="mt-1 text-xs text-ink-muted">{t('messages.groupHint')}</p>
            <label className="mt-3 block">
              <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {t('messages.groupName')}
              </span>
              <input
                value={groupName}
                onChange={(event) => setGroupName(event.target.value)}
                maxLength={80}
                placeholder={t('messages.groupPlaceholder')}
                className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-gold-line focus:ring-2 focus:ring-teal-soft"
              />
            </label>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink-muted">
              {t('messages.peopleInGroup')}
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
              {t('messages.createGroup')}
            </Button>
          </div>

          <div>
            <p className="text-sm font-semibold text-ink">{t('messages.teamMembers')}</p>
            <p className="mt-1 text-xs text-ink-muted">{t('messages.directHint')}</p>
            <div className="mt-2">
              <SearchInput
                value={peopleQuery}
                onChange={setPeopleQuery}
                placeholder={t('messages.searchCrew')}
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
                      <span className="text-xs text-ink-muted">
                        {t('messages.directRole', { role: person.role })}
                      </span>
                    </span>
                    {isOffice && <OnlineDot online={isOnline(person.id)} />}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-sm font-semibold text-ink">{t('messages.jobCrew')}</p>
            <p className="mt-1 text-xs text-ink-muted">{t('messages.jobCrewHint')}</p>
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
                      <span className="text-xs text-ink-muted">
                        {t('messages.jobSubtitle', { number: job.jobNumber })}
                      </span>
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
            <SearchInput value={query} onChange={setQuery} placeholder={t('messages.search')} />
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setShowArchived(false)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-semibold uppercase tracking-wide',
                  !showArchived ? 'bg-teal-fill text-on-teal' : 'text-ink-muted hover:bg-surface',
                )}
              >
                {t('messages.inbox')}
              </button>
              <button
                type="button"
                onClick={() => setShowArchived(true)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-semibold uppercase tracking-wide',
                  showArchived ? 'bg-teal-fill text-on-teal' : 'text-ink-muted hover:bg-surface',
                )}
              >
                {t('messages.archived')}
                {archivedCount > 0 ? ` · ${archivedCount}` : ''}
              </button>
            </div>
          </div>
          {!ready ? (
            <p className="px-4 py-8 text-sm text-ink-muted">{t('messages.loading')}</p>
          ) : visible.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={<MessageSquare className="h-6 w-6" />}
                title={showArchived ? t('messages.noneArchived') : t('messages.none')}
                description={showArchived ? t('messages.noneArchivedHint') : t('messages.subtitle')}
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
                          {t(kindLabelKey(conversation.kind))}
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
                        ? t('messages.created', { when: formatDateTime(conversation.createdAt) })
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
                      aria-label={t('messages.groupName')}
                      className="w-full min-w-0 rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-semibold text-ink outline-none focus:border-gold-line focus:ring-2 focus:ring-teal-soft sm:flex-1"
                    />
                    <div className="flex items-center gap-2">
                      <Button type="submit" size="sm" disabled={renameSaving || !renameValue.trim()}>
                        {t('common.save')}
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
                        {t('common.cancel')}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink">{selected.title}</p>
                    {canRenameSelected && (
                      <button
                        type="button"
                        aria-label={t('messages.renameGroup')}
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
                      {t(kindLabelKey(selected.kind))}
                    </span>
                  </div>
                )}
                <p className="text-xs text-ink-muted">{selected.audience}</p>
                <p className="mt-1 text-[11px] text-ink-subtle">
                  {selected.kind === 'group'
                    ? t('messages.created', { when: formatDateTime(selected.createdAt) })
                    : t('messages.started', { when: formatDateTime(selected.createdAt) })}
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
                    {t('messages.openJob')}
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
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="lg:hidden"
                  onClick={() => setParams({})}
                >
                  {t('common.back')}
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
