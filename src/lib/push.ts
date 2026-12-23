import { getSupabase } from './supabase/client'

export type PushSupport =
  | 'unsupported'
  | 'needs-home-screen'
  | 'ready'
  | 'denied'
  | 'subscribed'

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  const iPhone = /iPad|iPhone|iPod/.test(ua)
  const iPadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  return iPhone || iPadOs
}

export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false
  const media = window.matchMedia('(display-mode: standalone)').matches
  const iosStandalone = 'standalone' in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  return media || iosStandalone
}

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

export async function registerFieldServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  return navigator.serviceWorker.register('/sw.js', { scope: '/' })
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i)
  return output
}

async function vapidPublicKey(): Promise<string> {
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase.functions.invoke('message-push', {
    body: { action: 'publicKey' },
  })
  if (error) throw error
  const key = data && typeof data === 'object' && 'publicKey' in data ? String(data.publicKey) : ''
  if (!key) throw new Error('Message alerts are not configured yet.')
  return key
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.ready
  return registration.pushManager.getSubscription()
}

async function saveSubscription(subscription: PushSubscription): Promise<void> {
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase is not configured')
  const json = subscription.toJSON()
  const endpoint = json.endpoint
  const p256dh = json.keys?.p256dh
  const auth = json.keys?.auth
  if (!endpoint || !p256dh || !auth) throw new Error('Could not read this device’s alert subscription.')

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Sign in to enable message alerts.')

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: user.id,
      endpoint,
      p256dh,
      auth,
      user_agent: navigator.userAgent.slice(0, 300),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'endpoint' },
  )
  if (error) throw error
}

export async function getPushSupport(): Promise<PushSupport> {
  if (!pushSupported()) {
    if (isIosDevice() && !isStandaloneDisplay()) return 'needs-home-screen'
    return 'unsupported'
  }
  if (isIosDevice() && !isStandaloneDisplay()) return 'needs-home-screen'
  if (Notification.permission === 'denied') return 'denied'
  const existing = await currentSubscription().catch(() => null)
  if (existing && Notification.permission === 'granted') return 'subscribed'
  return 'ready'
}

export async function enableMessagePush(): Promise<void> {
  if (!pushSupported()) throw new Error('This browser cannot receive message alerts.')
  if (isIosDevice() && !isStandaloneDisplay()) {
    throw new Error('Add Britton Field to the Home Screen, then open it from that icon.')
  }

  await registerFieldServiceWorker()
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error('Notifications are blocked. Allow them in iPhone Settings for Britton Field.')
  }

  const registration = await navigator.serviceWorker.ready
  const publicKey = await vapidPublicKey()
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }))
  await saveSubscription(subscription)
}

export async function syncMessagePush(): Promise<void> {
  if (!pushSupported() || Notification.permission !== 'granted') return
  if (isIosDevice() && !isStandaloneDisplay()) return
  try {
    await registerFieldServiceWorker()
    const registration = await navigator.serviceWorker.ready
    let subscription = await registration.pushManager.getSubscription()
    if (!subscription) {
      const publicKey = await vapidPublicKey()
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      })
    }
    await saveSubscription(subscription)
  } catch (error) {
    console.error('Could not sync message alerts', error)
  }
}

export async function disableMessagePush(): Promise<void> {
  const supabase = getSupabase()
  const subscription = pushSupported() ? await currentSubscription().catch(() => null) : null
  if (subscription) {
    if (supabase) {
      await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
    }
    await subscription.unsubscribe()
  } else if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) await supabase.from('push_subscriptions').delete().eq('user_id', user.id)
  }
}

export async function notifyMessagePush(messageId: string): Promise<void> {
  const supabase = getSupabase()
  if (!supabase) return
  const { error } = await supabase.functions.invoke('message-push', {
    body: { messageId },
  })
  if (error) console.error('Could not send message alerts', error)
}
