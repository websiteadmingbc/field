import { useEffect, useRef, useState } from 'react'
import { MessageSquare } from 'lucide-react'
import { Card, SectionHeader } from '../ui/Card'
import { useMessaging } from '../../context/MessagingContext'
import { MessageThread } from './MessageThread'

export function JobChatPanel({ jobId, jobName }: { jobId: string; jobName: string }) {
  const { openJobChat, error } = useMessaging()
  const openJobChatRef = useRef(openJobChat)
  openJobChatRef.current = openJobChat
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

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
          setLoadError(err instanceof Error ? err.message : 'Could not open this job chat')
        }
      })
    return () => {
      cancelled = true
    }
  }, [jobId])

  return (
    <section className="space-y-4">
      <SectionHeader
        title="Job chat"
        subtitle={`Everyone who can open ${jobName} can read and reply here.`}
      />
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
            emptyLabel="No job chat messages yet. Ask a question or leave a hand-off note."
          />
        )}
      </Card>
    </section>
  )
}
