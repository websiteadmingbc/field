import type { ReactNode } from 'react'
import { Shield, MapPin, EyeOff, FileText } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { ThemeToggle } from '../components/ThemeToggle'
import { useApp } from '../context/AppContext'
import { useMessaging } from '../context/MessagingContext'

export function PrivacyPage() {
  const { resetDemo } = useApp()
  const { resetDemo: resetDemoMessages } = useMessaging()

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="animate-fade-up">
        <p className="text-sm font-semibold text-teal">Built for the crew</p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink">
          Privacy & trust
        </h1>
        <p className="mt-2 text-ink-muted">
          Britton Field is a tool for contractors — not a tool to monitor them. This proof of
          concept stores data only on your device.
        </p>
      </header>

      <Card className="space-y-5 p-6 animate-fade-up stagger-1">
        <Principle
          icon={<EyeOff className="h-5 w-5" />}
          title="No employee tracking"
          body="No continuous GPS tracking, background location, geofencing, automatic attendance, productivity scores, or hidden usage monitoring. Office roles can see who currently has the app open. That status is live only — the app does not keep last-seen history."
        />
        <Principle
          icon={<MapPin className="h-5 w-5" />}
          title="Location stays optional"
          body="Job site addresses are job information. Directions open in your maps app when you choose. Viewing a job never requires sharing your current location."
        />
        <Principle
          icon={<FileText className="h-5 w-5" />}
          title="Logs document the job — not you"
          body="Daily logs capture work progress and hand-off notes. There are no individual performance dashboards or rankings by activity."
        />
        <Principle
          icon={<FileText className="h-5 w-5" />}
          title="Job documents stay controlled"
          body="Contracts, drawings, permits, and other customer job files live in a private Document Library on each job — not on a public web URL. Every new file defaults to Internal (office only). Field crew and named people see a file only after Operations marks it Crew or Shared. Access follows your app role and job assignment. Soft delete goes to Trash first; permanent purge requires Owner confirmation and retention checks. Downloads use short-lived signed links."
        />
        <Principle
          icon={<Shield className="h-5 w-5" />}
          title="What is saved"
          body="When connected to the company workspace, job details, logs, photos, messages, and Document Library files are stored in Great Britton’s secured Supabase project (encryption in transit; private storage at rest). Direct messages are visible to the two people in the thread. A group chat is visible to the people added to that group. Job chat is visible to people who can open that job. Only the person who started a direct or group conversation can archive it. Anyone who can open a job can archive that job chat. Archived threads stay available under Archived. If you turn on message alerts, this device stores a push subscription so a new message can notify you. California-oriented practice: limit who can see personal and confidential project information, and keep need-to-know access. Demo mode may still keep sample data only on this device."
        />
      </Card>

      <Card className="p-6 animate-fade-up stagger-2">
        <h2 className="font-display text-lg font-semibold text-ink">Appearance</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Switch between light and dark. Your choice is saved on this device.
        </p>
        <div className="mt-4">
          <ThemeToggle />
        </div>
      </Card>

      <Card className="p-6 animate-fade-up stagger-2">
        <h2 className="font-display text-lg font-semibold text-ink">Demo controls</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Reset restores the original sample South Bay jobs and clears photos you uploaded in this browser.
        </p>
        <Button
          className="mt-4"
          variant="outline"
          onClick={() => {
            if (confirm('Reset all demo data?')) {
              void resetDemo()
              resetDemoMessages()
            }
          }}
        >
          Reset Demo Data
        </Button>
      </Card>

      <p className="text-center text-xs text-ink-subtle animate-fade-up stagger-3">
        Britton Field · Great Britton Construction · Demonstration data only
      </p>
    </div>
  )
}

function Principle({
  icon,
  title,
  body,
}: {
  icon: ReactNode
  title: string
  body: string
}) {
  return (
    <div className="flex gap-4">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-soft text-teal">
        {icon}
      </div>
      <div>
        <h3 className="font-semibold text-ink">{title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-ink-muted">{body}</p>
      </div>
    </div>
  )
}
