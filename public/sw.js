/* Britton Field service worker: Home Screen install + message push. */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Britton Field',
    body: 'New message',
    url: '/messages',
  }

  try {
    if (event.data) {
      payload = { ...payload, ...event.data.json() }
    }
  } catch {
    const text = event.data ? event.data.text() : ''
    if (text) payload.body = text
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || 'Britton Field', {
      body: payload.body || 'New message',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: payload.url || '/messages' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = event.notification.data?.url || '/messages'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          if ('navigate' in client) {
            return client.navigate(target).then((navigated) => (navigated || client).focus())
          }
          return client.focus()
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(target)
      }
      return undefined
    }),
  )
})
