import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Eye } from 'lucide-react'
import { CustomerCommunicationViewModal } from '../CustomerCommunicationViewModal'
import { Button } from '../ui/Button'
import { Card, SectionHeader } from '../ui/Card'
import { useApp } from '../../context/AppContext'
import { useAuth } from '../../context/AuthContext'
import { markCustomerThreadRead } from '../../lib/customerThreadRead'
import { formatShortDate, formatTime, todayISO } from '../../lib/utils'
import { canManageCustomerCommunications } from '../../types/auth'
import type {
  CommunicationMessageType,
  CommunicationPriority,
  CommunicationVisibility,
  CustomerCommunication,
} from '../../types'

const MESSAGE_TYPE_OPTIONS: { value: CommunicationMessageType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone conversation' },
  { value: 'other', label: 'Other' },
]

const PRIORITY_OPTIONS: { value: CommunicationPriority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
]

const VISIBILITY_OPTIONS: { value: CommunicationVisibility; label: string }[] = [
  { value: 'all', label: 'All (anyone on the job)' },
  { value: 'supervisor', label: 'Supervisor+' },
  { value: 'operations', label: 'Operations (GM / Ops / Admin)' },
]

type CommFormState = {
  recipient_name: string
  sender_name: string
  communicated_on: string
  communicated_at: string
  device_type: string
  message_type: CommunicationMessageType
  priority: CommunicationPriority
  visibility: CommunicationVisibility
  body: string
}

const fieldClass =
  'mt-1.5 h-11 w-full rounded-md border border-border bg-surface px-3 text-ink outline-none focus:border-gold-line'
const areaClass =
  'mt-1.5 min-h-[88px] w-full rounded-md border border-border bg-surface px-3 py-2 text-ink outline-none focus:border-gold-line'

function emptyCommForm(senderName = '', recipientName = ''): CommFormState {
  return {
    recipient_name: recipientName,
    sender_name: senderName,
    communicated_on: todayISO(),
    communicated_at: '',
    device_type: '',
    message_type: 'phone',
    priority: 'normal',
    visibility: 'all',
    body: '',
  }
}

function visibilityLabel(v: CommunicationVisibility): string {
  return VISIBILITY_OPTIONS.find((o) => o.value === v)?.label ?? v
}

function messageTypeLabel(v: CommunicationMessageType): string {
  return MESSAGE_TYPE_OPTIONS.find((o) => o.value === v)?.label ?? v
}

function priorityLabel(v: CommunicationPriority): string {
  return PRIORITY_OPTIONS.find((o) => o.value === v)?.label ?? v
}

function senderLooksLikeCustomer(senderName: string, customerName: string): boolean {
  const sender = senderName.trim().toLowerCase()
  const customer = customerName.trim().toLowerCase()
  if (!sender || !customer) return false
  return sender === customer || sender.includes(customer) || customer.includes(sender)
}

export function JobCustomerPanel({
  jobId,
  customerName,
}: {
  jobId: string
  customerName: string
}) {
  const { data, saveCustomerCommunication, deleteCustomerCommunication } = useApp()
  const { profile, session } = useAuth()
  const canManage = canManageCustomerCommunications(profile?.app_role)
  const userId = profile?.id ?? session?.user?.id ?? data.currentUserId
  const senderName = profile?.full_name ?? ''
  const recipientName = customerName.trim() || 'Customer'

  const communications = useMemo(
    () =>
      data.customerCommunications
        .filter((item) => item.jobId === jobId)
        .sort((a, b) => {
          const byDate = a.communicatedOn.localeCompare(b.communicatedOn)
          if (byDate !== 0) return byDate
          return a.createdAt.localeCompare(b.createdAt)
        }),
    [data.customerCommunications, jobId],
  )

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [logOpen, setLogOpen] = useState(false)
  const [commForm, setCommForm] = useState<CommFormState>(() =>
    emptyCommForm(senderName, recipientName),
  )
  const [editingCommId, setEditingCommId] = useState<string | null>(null)
  const [viewingComm, setViewingComm] = useState<CustomerCommunication | null>(null)

  useEffect(() => {
    if (userId) markCustomerThreadRead(userId, jobId)
  }, [userId, jobId, communications.length])

  useEffect(() => {
    if (!editingCommId && senderName) {
      setCommForm((form) => (form.sender_name ? form : { ...form, sender_name: senderName }))
    }
  }, [senderName, editingCommId])

  function startEdit(item: CustomerCommunication) {
    setEditingCommId(item.id)
    setLogOpen(true)
    setCommForm({
      recipient_name: item.recipientName,
      sender_name: item.senderName,
      communicated_on: item.communicatedOn,
      communicated_at: item.communicatedAt ? item.communicatedAt.slice(0, 5) : '',
      device_type: item.deviceType,
      message_type: item.messageType,
      priority: item.priority,
      visibility: item.visibility,
      body: item.body,
    })
    setNotice(null)
    setError(null)
  }

  function cancelEdit() {
    setEditingCommId(null)
    setCommForm(emptyCommForm(senderName, recipientName))
  }

  async function sendToCustomer(event: FormEvent) {
    event.preventDefault()
    if (!canManage || sending) return
    const body = draft.trim()
    if (!body) return
    setSending(true)
    setError(null)
    setNotice(null)
    try {
      await saveCustomerCommunication({
        jobId,
        recipientName,
        senderName: senderName || 'Office',
        communicatedOn: todayISO(),
        communicatedAt: null,
        deviceType: '',
        messageType: 'text',
        priority: 'normal',
        visibility: 'all',
        body,
      })
      setDraft('')
      if (userId) markCustomerThreadRead(userId, jobId)
      setNotice('Sent to the customer thread.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send to the customer')
    } finally {
      setSending(false)
    }
  }

  async function saveLog(event: FormEvent) {
    event.preventDefault()
    if (!canManage || sending) return
    setSending(true)
    setError(null)
    setNotice(null)
    try {
      if (!commForm.recipient_name.trim()) throw new Error('Recipient name is required.')
      if (!commForm.sender_name.trim()) throw new Error('Sender name is required.')
      if (!commForm.body.trim()) throw new Error('Message / notes are required.')
      const wasEditing = Boolean(editingCommId)
      await saveCustomerCommunication({
        id: editingCommId ?? undefined,
        jobId,
        recipientName: commForm.recipient_name.trim(),
        senderName: commForm.sender_name.trim(),
        communicatedOn: commForm.communicated_on || todayISO(),
        communicatedAt: commForm.communicated_at
          ? `${commForm.communicated_at}:00`.slice(0, 8)
          : null,
        deviceType: commForm.device_type.trim(),
        messageType: commForm.message_type,
        priority: commForm.priority,
        visibility: commForm.visibility,
        body: commForm.body.trim(),
      })
      cancelEdit()
      setLogOpen(false)
      if (userId) markCustomerThreadRead(userId, jobId)
      setNotice(wasEditing ? 'Customer communication updated.' : 'Customer communication submitted.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save communication')
    } finally {
      setSending(false)
    }
  }

  async function removeComm(id: string) {
    if (!canManage || !confirm('Delete this customer communication?')) return
    setSending(true)
    setError(null)
    try {
      await deleteCustomerCommunication(id)
      if (editingCommId === id) cancelEdit()
      setNotice('Customer communication deleted.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="space-y-4">
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-gold-line bg-teal-soft px-4 py-3"
      >
        <Eye className="mt-0.5 h-5 w-5 shrink-0 text-teal" />
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-ink">
            Visible to customer
          </p>
          <p className="mt-0.5 text-sm text-ink-muted">
            This is the customer thread for this job. Keep internal notes in Team Chat.
          </p>
        </div>
      </div>

      {error && (
        <p className="rounded-md border border-rose/30 bg-rose-soft px-3 py-2 text-sm text-rose">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-md border border-emerald/30 bg-emerald-soft px-3 py-2 text-sm text-emerald">
          {notice}
        </p>
      )}

      <Card className="overflow-hidden">
        <div className="border-b border-border px-5 py-4">
          <SectionHeader
            title="Customer"
            subtitle="Messages and logged conversations with the customer"
          />
        </div>
        <div className="max-h-[28rem] space-y-3 overflow-y-auto px-4 py-4">
          {communications.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-muted">
              No customer messages yet. Send the first one below.
            </p>
          ) : (
            communications.map((item) => {
              const inbound = senderLooksLikeCustomer(item.senderName, recipientName)
              const mine = !inbound && item.authorId === userId
              return (
                <div
                  key={item.id}
                  className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[min(85%,36rem)] rounded-2xl px-3.5 py-2.5 ${
                      mine
                        ? 'border border-gold-line bg-charcoal-light text-white'
                        : 'bg-surface text-ink'
                    }`}
                  >
                    <p
                      className={`text-[11px] font-semibold uppercase tracking-wide ${
                        mine ? 'text-white/70' : 'text-teal'
                      }`}
                    >
                      {item.senderName}
                      {' · '}
                      {messageTypeLabel(item.messageType)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{item.body}</p>
                    <p className={`mt-1 text-[11px] ${mine ? 'text-white/70' : 'text-ink-subtle'}`}>
                      {formatShortDate(item.communicatedOn)}
                      {item.communicatedAt ? ` · ${formatTime(item.communicatedAt.slice(0, 5))}` : ''}
                      {' · '}
                      To {item.recipientName}
                      {' · '}
                      {priorityLabel(item.priority)}
                      {' · '}
                      Visible: {visibilityLabel(item.visibility)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setViewingComm(item)}
                      >
                        View
                      </Button>
                      {canManage && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => startEdit(item)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={sending}
                            onClick={() => void removeComm(item.id)}
                          >
                            Delete
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {canManage ? (
          <form
            onSubmit={(event) => void sendToCustomer(event)}
            className="border-t border-border bg-surface-raised p-3"
          >
            <label className="sr-only" htmlFor={`customer-message-${jobId}`}>
              Message the customer
            </label>
            <div className="flex items-end gap-2">
              <textarea
                id={`customer-message-${jobId}`}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    event.currentTarget.form?.requestSubmit()
                  }
                }}
                rows={2}
                maxLength={4000}
                placeholder="Message the customer…"
                className="min-h-11 min-w-0 flex-1 resize-none rounded-md border border-border bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-gold-line focus:ring-2 focus:ring-teal-soft"
              />
              <Button
                type="submit"
                size="md"
                className="h-11 shrink-0 px-4"
                disabled={!draft.trim() || sending}
              >
                Send to Customer
              </Button>
            </div>
          </form>
        ) : (
          <p className="border-t border-border px-5 py-4 text-sm text-ink-muted">
            Only Operations (Admin, GM, Ops Manager) can message the customer.
          </p>
        )}
      </Card>

      <CustomerCommunicationViewModal
        communication={viewingComm}
        onClose={() => setViewingComm(null)}
      />

      {canManage && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SectionHeader
              title={editingCommId ? 'Edit communication' : 'Log a call, email, or visit'}
              subtitle="Use this for conversations that happened outside the message box"
            />
            {!logOpen && !editingCommId && (
              <Button type="button" variant="outline" size="sm" onClick={() => setLogOpen(true)}>
                Log communication
              </Button>
            )}
          </div>
          {(logOpen || editingCommId) && (
            <form onSubmit={(event) => void saveLog(event)} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">
                  Recipient name
                  <input
                    required
                    value={commForm.recipient_name}
                    onChange={(e) =>
                      setCommForm((form) => ({ ...form, recipient_name: e.target.value }))
                    }
                    className={fieldClass}
                  />
                </label>
                <label className="text-sm font-semibold">
                  Sender name
                  <input
                    required
                    value={commForm.sender_name}
                    onChange={(e) =>
                      setCommForm((form) => ({ ...form, sender_name: e.target.value }))
                    }
                    className={fieldClass}
                  />
                </label>
                <label className="text-sm font-semibold">
                  Date
                  <input
                    type="date"
                    required
                    value={commForm.communicated_on}
                    onChange={(e) =>
                      setCommForm((form) => ({ ...form, communicated_on: e.target.value }))
                    }
                    className={fieldClass}
                  />
                </label>
                <label className="text-sm font-semibold">
                  Time
                  <input
                    type="time"
                    value={commForm.communicated_at}
                    onChange={(e) =>
                      setCommForm((form) => ({ ...form, communicated_at: e.target.value }))
                    }
                    className={fieldClass}
                  />
                </label>
                <label className="text-sm font-semibold">
                  Device type
                  <input
                    value={commForm.device_type}
                    onChange={(e) =>
                      setCommForm((form) => ({ ...form, device_type: e.target.value }))
                    }
                    placeholder="iPhone / Desktop"
                    className={fieldClass}
                  />
                </label>
                <label className="text-sm font-semibold">
                  Message type
                  <select
                    value={commForm.message_type}
                    onChange={(e) =>
                      setCommForm((form) => ({
                        ...form,
                        message_type: e.target.value as CommunicationMessageType,
                      }))
                    }
                    className={fieldClass}
                  >
                    {MESSAGE_TYPE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-semibold">
                  Priority
                  <select
                    value={commForm.priority}
                    onChange={(e) =>
                      setCommForm((form) => ({
                        ...form,
                        priority: e.target.value as CommunicationPriority,
                      }))
                    }
                    className={fieldClass}
                  >
                    {PRIORITY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-semibold">
                  Visibility
                  <select
                    value={commForm.visibility}
                    onChange={(e) =>
                      setCommForm((form) => ({
                        ...form,
                        visibility: e.target.value as CommunicationVisibility,
                      }))
                    }
                    className={fieldClass}
                  >
                    {VISIBILITY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block text-sm font-semibold">
                Message / notes
                <textarea
                  required
                  value={commForm.body}
                  onChange={(e) => setCommForm((form) => ({ ...form, body: e.target.value }))}
                  rows={4}
                  className={areaClass}
                  placeholder="What was discussed or sent…"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={sending}>
                  {sending ? 'Saving…' : editingCommId ? 'Save changes' : 'Submit'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    cancelEdit()
                    setLogOpen(false)
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}
    </section>
  )
}
