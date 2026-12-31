import type { ReactNode } from 'react'
import { Shield, MapPin, EyeOff, FileText } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { LanguageToggle } from '../components/LanguageToggle'
import { ThemeToggle } from '../components/ThemeToggle'
import { useApp } from '../context/AppContext'
import { useLocale } from '../context/LocaleContext'
import { useMessaging } from '../context/MessagingContext'

export function PrivacyPage() {
  const { resetDemo } = useApp()
  const { t } = useLocale()
  const { resetDemo: resetDemoMessages } = useMessaging()

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="animate-fade-up">
        <p className="text-sm font-semibold text-teal">{t('privacy.kicker')}</p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink">
          {t('privacy.title')}
        </h1>
        <p className="mt-2 text-ink-muted">{t('privacy.intro')}</p>
      </header>

      <Card className="space-y-5 p-6 animate-fade-up stagger-1">
        <Principle
          icon={<EyeOff className="h-5 w-5" />}
          title={t('privacy.noTracking')}
          body={t('privacy.noTrackingBody')}
        />
        <Principle
          icon={<MapPin className="h-5 w-5" />}
          title={t('privacy.location')}
          body={t('privacy.locationBody')}
        />
        <Principle
          icon={<FileText className="h-5 w-5" />}
          title={t('privacy.logs')}
          body={t('privacy.logsBody')}
        />
        <Principle
          icon={<FileText className="h-5 w-5" />}
          title={t('privacy.docs')}
          body={t('privacy.docsBody')}
        />
        <Principle
          icon={<Shield className="h-5 w-5" />}
          title={t('privacy.saved')}
          body={t('privacy.savedBody')}
        />
      </Card>

      <Card className="p-6 animate-fade-up stagger-2">
        <h2 className="font-display text-lg font-semibold text-ink">{t('privacy.appearance')}</h2>
        <p className="mt-1 text-sm text-ink-muted">{t('privacy.appearanceHint')}</p>
        <div className="mt-4">
          <ThemeToggle />
        </div>
      </Card>

      <Card className="p-6 animate-fade-up stagger-2">
        <h2 className="font-display text-lg font-semibold text-ink">{t('privacy.language')}</h2>
        <p className="mt-1 text-sm text-ink-muted">{t('privacy.languageHint')}</p>
        <div className="mt-4">
          <LanguageToggle />
        </div>
      </Card>

      <Card className="p-6 animate-fade-up stagger-2">
        <h2 className="font-display text-lg font-semibold text-ink">{t('privacy.demo')}</h2>
        <p className="mt-1 text-sm text-ink-muted">{t('privacy.demoHint')}</p>
        <Button
          className="mt-4"
          variant="outline"
          onClick={() => {
            if (confirm(t('privacy.resetConfirm'))) {
              void resetDemo()
              resetDemoMessages()
            }
          }}
        >
          {t('nav.resetDemo')}
        </Button>
      </Card>

      <p className="text-center text-xs text-ink-subtle animate-fade-up stagger-3">
        {t('privacy.footer')}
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
