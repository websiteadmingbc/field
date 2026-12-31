import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ClipboardList, Lightbulb } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card, SectionHeader } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { useApp } from '../context/AppContext'
import { useLocale } from '../context/LocaleContext'
import { formatRelative, formatShortDate, todayISO } from '../lib/utils'
import type { DailyLog } from '../types'
import type { MessageKey } from '../i18n'

const suggestions: Array<{ id: string; labelKey: MessageKey }> = [
  { id: 'work', labelKey: 'log.suggest.work' },
  { id: 'materials', labelKey: 'log.suggest.materials' },
  { id: 'change', labelKey: 'log.suggest.change' },
  { id: 'access', labelKey: 'log.suggest.access' },
  { id: 'followup', labelKey: 'log.suggest.followup' },
]

const emptyForm = {
  id: undefined as string | undefined,
  jobId: '',
  date: todayISO(),
  workCompleted: '',
  materialsUsed: '',
  issues: '',
  notesForNext: '',
}

export function DailyLogPage() {
  const { data, saveDailyLog, deleteDailyLog, getJob, getContact, currentUser } = useApp()
  const { t } = useLocale()
  const [params] = useSearchParams()
  const [form, setForm] = useState({ ...emptyForm })
  const [savedMsg, setSavedMsg] = useState<'draft' | 'submitted' | ''>('')

  useEffect(() => {
    const jobParam = params.get('job')
    const issue = params.get('issue')
    setForm((f) => ({
      ...f,
      jobId: jobParam || f.jobId || data.jobs[0]?.id || '',
      issues: issue ? t('log.issuePrefill') : f.issues,
    }))
  }, [params, data.jobs, t])

  const logs = useMemo(
    () =>
      [...data.dailyLogs].sort(
        (a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.date.localeCompare(a.date),
      ),
    [data.dailyLogs],
  )

  function loadLog(log: DailyLog) {
    setForm({
      id: log.id,
      jobId: log.jobId,
      date: log.date,
      workCompleted: log.workCompleted,
      materialsUsed: log.materialsUsed,
      issues: log.issues,
      notesForNext: log.notesForNext,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function applySuggestion(id: string, text: string) {
    if (id === 'work') {
      setForm((f) => ({
        ...f,
        workCompleted: f.workCompleted || t('log.suggest.workFill'),
      }))
      return
    }
    if (id === 'materials' || id === 'change' || id === 'access' || id === 'followup') {
      setForm((f) => ({
        ...f,
        issues: f.issues ? `${f.issues}\n${text}` : text,
      }))
    }
  }

  function handleSave(status: 'draft' | 'submitted') {
    if (!form.jobId) return
    const id = saveDailyLog(
      {
        id: form.id,
        jobId: form.jobId,
        date: form.date,
        workCompleted: form.workCompleted,
        materialsUsed: form.materialsUsed,
        issues: form.issues,
        notesForNext: form.notesForNext,
      },
      status,
    )
    setForm((f) => ({ ...f, id }))
    setSavedMsg(status)
    setTimeout(() => setSavedMsg(''), 2500)
    if (status === 'submitted') {
      setForm({ ...emptyForm, jobId: form.jobId })
    }
  }

  return (
    <div className="space-y-8">
      <header className="animate-fade-up">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">{t('log.title')}</h1>
        <p className="mt-1 max-w-xl text-ink-muted">
          {t('log.subtitle', { name: currentUser?.name ?? '' })}
        </p>
      </header>

      <Card className="p-5 sm:p-6 animate-fade-up stagger-1">
        <SectionHeader
          title={form.id ? t('log.editEntry') : t('log.newEntry')}
          subtitle={t('log.subtitleForm')}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1.5 block font-semibold text-ink">{t('common.job')}</span>
            <select
              value={form.jobId}
              onChange={(e) => setForm((f) => ({ ...f, jobId: e.target.value }))}
              className="h-12 w-full rounded-xl border border-border bg-surface-raised px-3 outline-none focus:border-teal-bright"
            >
              {data.jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.jobNumber} — {j.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-semibold text-ink">{t('log.date')}</span>
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              className="h-12 w-full rounded-xl border border-border px-3 outline-none focus:border-teal-bright"
            />
          </label>
        </div>

        <div className="mt-4">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
            <Lightbulb className="h-3.5 w-3.5" />
            {t('log.suggestions')}
          </p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => {
              const label = t(s.labelKey)
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => applySuggestion(s.id, label)}
                  className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink-muted transition hover:border-teal hover:text-teal"
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <Field
            label={t('log.workCompleted')}
            value={form.workCompleted}
            onChange={(v) => setForm((f) => ({ ...f, workCompleted: v }))}
            placeholder={t('log.workPlaceholder')}
          />
          <Field
            label={t('log.materials')}
            value={form.materialsUsed}
            onChange={(v) => setForm((f) => ({ ...f, materialsUsed: v }))}
            placeholder={t('log.materialsPlaceholder')}
          />
          <Field
            label={t('log.issues')}
            value={form.issues}
            onChange={(v) => setForm((f) => ({ ...f, issues: v }))}
            placeholder={t('log.issuesPlaceholder')}
          />
          <Field
            label={t('log.notes')}
            value={form.notesForNext}
            onChange={(v) => setForm((f) => ({ ...f, notesForNext: v }))}
            placeholder={t('log.notesPlaceholder')}
          />
        </div>

        <p className="mt-3 text-xs text-ink-subtle">{t('log.photosHint')}</p>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={() => handleSave('draft')}>
            {t('log.saveDraft')}
          </Button>
          <Button type="button" onClick={() => handleSave('submitted')}>
            {t('log.submit')}
          </Button>
          {form.id && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setForm({ ...emptyForm, jobId: form.jobId })}
            >
              {t('log.clear')}
            </Button>
          )}
          {savedMsg && (
            <span className="text-sm font-medium text-teal">
              {savedMsg === 'draft' ? t('log.draftSaved') : t('log.submitted')}
            </span>
          )}
        </div>
      </Card>

      <section className="animate-fade-up stagger-2">
        <SectionHeader title={t('log.recent')} />
        {logs.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            title={t('log.none')}
            description={t('log.noneHint')}
          />
        ) : (
          <div className="space-y-3">
            {logs.map((log) => {
              const job = getJob(log.jobId)
              const author = getContact(log.authorId)
              const statusKey = log.status === 'draft' ? 'log.status.draft' : 'log.status.submitted'
              return (
                <Card key={log.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/jobs/${log.jobId}`}
                        className="font-semibold text-ink hover:text-teal"
                      >
                        {job?.name ?? t('common.job')}
                      </Link>
                      <p className="text-xs text-ink-muted">
                        {formatShortDate(log.date)} · {author?.name} ·{' '}
                        <span className="capitalize">{t(statusKey)}</span>
                      </p>
                    </div>
                    <span className="text-xs text-ink-subtle">{formatRelative(log.updatedAt)}</span>
                  </div>
                  {log.workCompleted && (
                    <p className="mt-3 text-sm text-ink-muted">{log.workCompleted}</p>
                  )}
                  {log.issues && (
                    <p className="mt-2 text-sm text-amber">{t('log.issuesLabel', { text: log.issues })}</p>
                  )}
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => loadLog(log)}>
                      {t('common.edit')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (confirm(t('log.deleteConfirm'))) deleteDailyLog(log.id)
                      }}
                    >
                      {t('common.delete')}
                    </Button>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder: string
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-semibold text-ink">{label}</span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        placeholder={placeholder}
        className="w-full rounded-xl border border-border px-3 py-3 outline-none focus:border-teal-bright"
      />
    </label>
  )
}
