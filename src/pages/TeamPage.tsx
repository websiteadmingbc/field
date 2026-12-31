import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail, MessageSquare, Phone, Users } from 'lucide-react'
import { OnlineDot } from '../components/OnlineDot'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { SearchInput } from '../components/ui/SearchInput'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../context/LocaleContext'
import { usePresence } from '../context/PresenceContext'
import { emailHref, phoneHref } from '../lib/utils'

export function TeamPage() {
  const { data, getJob, currentUser } = useApp()
  const { isOffice } = useAuth()
  const { t } = useLocale()
  const { isOnline } = usePresence()
  const [query, setQuery] = useState('')

  const people = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.contacts
      .filter((c) => c.isCrew)
      .filter((c) => {
        if (!q) return true
        return `${c.name} ${c.role} ${c.phone} ${c.email ?? ''}`.toLowerCase().includes(q)
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [data.contacts, query])

  return (
    <div className="space-y-6">
      <header className="animate-fade-up">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">{t('team.title')}</h1>
        <p className="mt-1 text-ink-muted">{t('team.subtitle')}</p>
      </header>

      <div className="animate-fade-up stagger-1">
        <SearchInput value={query} onChange={setQuery} placeholder={t('team.search')} />
      </div>

      {people.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={t('team.none')}
          description={t('team.noneHint')}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 animate-fade-up stagger-2">
          {people.map((person) => {
            const projects = (person.associatedJobIds ?? [])
              .map((id) => getJob(id))
              .filter(Boolean)
            return (
              <Card key={person.id} className="p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-gold-line/40 bg-teal-soft font-display text-sm font-bold uppercase text-teal">
                    {person.name
                      .split(' ')
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join('')}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-ink">{person.name}</p>
                      {isOffice && <OnlineDot online={isOnline(person.id)} />}
                    </div>
                    <p className="text-sm text-ink-muted">{person.role}</p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {person.id !== currentUser?.id && (
                    <Link to={`/messages?with=${person.id}`}>
                      <Button size="sm">
                        <MessageSquare className="h-3.5 w-3.5" />
                        {t('team.message')}
                      </Button>
                    </Link>
                  )}
                  <a href={phoneHref(person.phone)}>
                    <Button size="sm" variant="outline">
                      <Phone className="h-3.5 w-3.5" />
                      {t('common.call')}
                    </Button>
                  </a>
                  {person.email && (
                    <a href={emailHref(person.email)}>
                      <Button size="sm" variant="ghost">
                        <Mail className="h-3.5 w-3.5" />
                        {t('common.email')}
                      </Button>
                    </a>
                  )}
                </div>
                {projects.length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                      {t('team.assigned')}
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {projects.slice(0, 4).map((job) => (
                        <li key={job!.id}>
                          <Link
                            to={`/jobs/${job!.id}`}
                            className="text-sm text-teal hover:underline"
                          >
                            {job!.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
