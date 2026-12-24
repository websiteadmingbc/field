// Send iPhone / web push alerts when a Field message is saved.
// Deploy: npx supabase functions deploy message-push --remote=znkucrtehtyoatxfnozw --no-verify-jwt --yes
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'
import webpush from 'npm:web-push@3.6.7'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-message-push-secret',
}

type PushRow = {
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
}

type DayWindow = {
  enabled?: boolean
  allDay?: boolean
  start?: string
  end?: string
}

type PreferenceRow = {
  user_id: string
  timezone: string
  schedule_enabled: boolean
  days: Record<string, DayWindow> | null
}

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

function minutesFromTime(value: string | undefined, fallback: number): number {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) return fallback
  const [hour, minute] = value.split(':').map(Number)
  return hour * 60 + minute
}

function localClock(now: Date, timeZone: string) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now)
    const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]))
    const weekday = (lookup.weekday ?? 'Sun').slice(0, 3).toLowerCase()
    const hour = Number(lookup.hour)
    const minute = Number(lookup.minute)
    return {
      weekday: WEEKDAYS.includes(weekday as (typeof WEEKDAYS)[number]) ? weekday : 'sun',
      minutes: (Number.isFinite(hour) ? hour : 0) * 60 + (Number.isFinite(minute) ? minute : 0),
    }
  } catch {
    return localClock(now, 'America/Los_Angeles')
  }
}

function windowAllows(day: DayWindow | undefined, nowMinutes: number, which: 'today' | 'yesterday') {
  if (!day || day.enabled === false) return false
  if (day.allDay !== false) return which === 'today'
  const start = minutesFromTime(day.start, 7 * 60)
  const end = minutesFromTime(day.end, 18 * 60)
  if (start === end) return which === 'today'
  if (start < end) return which === 'today' && nowMinutes >= start && nowMinutes < end
  if (which === 'today') return nowMinutes >= start
  return nowMinutes < end
}

function alertsAllowed(prefs: PreferenceRow | undefined, now: Date): boolean {
  if (!prefs?.schedule_enabled) return true
  const clock = localClock(now, prefs.timezone || 'America/Los_Angeles')
  const todayIndex = WEEKDAYS.indexOf(clock.weekday as (typeof WEEKDAYS)[number])
  const yesterday = WEEKDAYS[(todayIndex + 6) % 7]
  const days = prefs.days ?? {}
  return (
    windowAllows(days[clock.weekday], clock.minutes, 'today') ||
    windowAllows(days[yesterday], clock.minutes, 'yesterday')
  )
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function preview(body: string): string {
  const text = body.replace(/\s+/g, ' ').trim()
  return text.length > 140 ? `${text.slice(0, 137)}…` : text
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const publicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
    const privateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'https://field.greatbrittongc.com'
    const webhookSecret = Deno.env.get('MESSAGE_PUSH_SECRET') ?? ''

    const admin = createClient(supabaseUrl, serviceKey)
    const payload = req.method === 'GET' ? { action: 'publicKey' } : await req.json().catch(() => ({}))

    if (payload?.action === 'publicKey') {
      if (!publicKey) return json({ error: 'Message alerts are not configured yet.' }, 503)
      return json({ publicKey })
    }

    const messageId = typeof payload?.messageId === 'string' ? payload.messageId : ''
    if (!messageId) return json({ error: 'messageId is required' }, 400)

    const providedSecret = req.headers.get('x-message-push-secret') ?? ''
    const fromWebhook = Boolean(webhookSecret) && providedSecret === webhookSecret

    if (!fromWebhook) {
      const authHeader = req.headers.get('Authorization')
      if (!authHeader) return json({ error: 'Sign in required' }, 401)
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      })
      const {
        data: { user },
        error: userError,
      } = await userClient.auth.getUser()
      if (userError || !user) return json({ error: 'Sign in required' }, 401)

      const { data: authored, error: authoredError } = await admin
        .from('messages')
        .select('id, author_id')
        .eq('id', messageId)
        .maybeSingle()
      if (authoredError) throw authoredError
      if (!authored || authored.author_id !== user.id) {
        return json({ error: 'Only the sender can trigger alerts for this message.' }, 403)
      }
    }

    if (!publicKey || !privateKey) {
      return json({ error: 'Message alerts are not configured yet.' }, 503)
    }

    const { data: claimed, error: claimError } = await admin
      .from('message_push_deliveries')
      .insert({ message_id: messageId })
      .select('message_id')
      .maybeSingle()
    if (claimError) {
      if (claimError.code === '23505') return json({ ok: true, duplicate: true })
      throw claimError
    }
    if (!claimed) return json({ ok: true, duplicate: true })

    const { data: message, error: messageError } = await admin
      .from('messages')
      .select('id, conversation_id, author_id, body')
      .eq('id', messageId)
      .maybeSingle()
    if (messageError) throw messageError
    if (!message) {
      await admin.from('message_push_deliveries').delete().eq('message_id', messageId)
      return json({ error: 'Message not found' }, 404)
    }

    const [{ data: conversation }, { data: author }] = await Promise.all([
      admin
        .from('conversations')
        .select('id, kind, title, project_id')
        .eq('id', message.conversation_id)
        .maybeSingle(),
      admin.from('profiles').select('full_name').eq('id', message.author_id).maybeSingle(),
    ])

    let projectName: string | null = null
    if (conversation?.kind === 'job' && conversation.project_id) {
      const { data: project } = await admin
        .from('projects')
        .select('name')
        .eq('id', conversation.project_id)
        .maybeSingle()
      projectName = project?.name ?? null
    }

    const authorName = author?.full_name?.trim() || 'Crew member'
    let title = authorName
    if (conversation?.kind === 'group') {
      title = `${conversation.title?.trim() || 'Group chat'} · ${authorName}`
    } else if (conversation?.kind === 'job') {
      title = `${projectName || 'Job chat'} · ${authorName}`
    }

    const { data: recipients, error: recipientError } = await admin.rpc(
      'message_push_recipient_ids',
      {
        p_conversation_id: message.conversation_id,
        p_author_id: message.author_id,
      },
    )
    if (recipientError) throw recipientError

    const recipientIds = ((recipients ?? []) as Array<{ user_id: string } | string>).map((row) =>
      typeof row === 'string' ? row : row.user_id,
    )

    if (recipientIds.length === 0) return json({ ok: true, sent: 0 })

    const [{ data: subscriptions, error: subscriptionError }, { data: preferences, error: preferenceError }] =
      await Promise.all([
        admin
          .from('push_subscriptions')
          .select('user_id, endpoint, p256dh, auth')
          .in('user_id', recipientIds),
        admin
          .from('message_notification_preferences')
          .select('user_id, timezone, schedule_enabled, days')
          .in('user_id', recipientIds),
      ])
    if (subscriptionError) throw subscriptionError
    if (preferenceError) throw preferenceError

    const prefsByUser = new Map(
      ((preferences ?? []) as PreferenceRow[]).map((row) => [row.user_id, row]),
    )
    const now = new Date()

    webpush.setVapidDetails(vapidSubject, publicKey, privateKey)

    const body = JSON.stringify({
      title,
      body: preview(message.body) || 'Sent a document',
      url: `/messages?c=${message.conversation_id}`,
    })

    let sent = 0
    let skipped = 0
    for (const row of (subscriptions ?? []) as PushRow[]) {
      if (!alertsAllowed(prefsByUser.get(row.user_id), now)) {
        skipped += 1
        continue
      }
      try {
        await webpush.sendNotification(
          {
            endpoint: row.endpoint,
            keys: { p256dh: row.p256dh, auth: row.auth },
          },
          body,
        )
        sent += 1
      } catch (error) {
        const status = typeof error === 'object' && error && 'statusCode' in error
          ? Number((error as { statusCode?: number }).statusCode)
          : 0
        if (status === 404 || status === 410) {
          await admin.from('push_subscriptions').delete().eq('endpoint', row.endpoint)
        } else {
          console.error('Push send failed', error)
        }
      }
    }

    return json({ ok: true, sent, skipped })
  } catch (error) {
    console.error(error)
    return json({ error: error instanceof Error ? error.message : 'Push failed' }, 500)
  }
})
