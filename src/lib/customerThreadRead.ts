const PREFIX = 'britton.customerThreadRead.'

function storageKey(userId: string, jobId: string): string {
  return `${PREFIX}${userId}.${jobId}`
}

export function getCustomerThreadReadAt(userId: string, jobId: string): string | null {
  try {
    return localStorage.getItem(storageKey(userId, jobId))
  } catch {
    return null
  }
}

export function markCustomerThreadRead(
  userId: string,
  jobId: string,
  at = new Date().toISOString(),
): void {
  try {
    localStorage.setItem(storageKey(userId, jobId), at)
  } catch {
    // Ignore quota or private-mode failures; unread badges are best-effort.
  }
}

function namesMatch(left: string, right: string): boolean {
  const a = left.trim().toLowerCase()
  const b = right.trim().toLowerCase()
  if (!a || !b) return false
  return a === b || a.includes(b) || b.includes(a)
}

export function customerThreadUnreadCount(
  communications: Array<{
    createdAt: string
    communicatedOn: string
    communicatedAt: string | null
    authorId: string | null
    senderName: string
  }>,
  userId: string,
  readAt: string | null,
  customerNames: string[],
): number {
  const ordered = [...communications].sort((a, b) => {
    const byDate = a.communicatedOn.localeCompare(b.communicatedOn)
    if (byDate !== 0) return byDate
    const aTime = a.communicatedAt ?? ''
    const bTime = b.communicatedAt ?? ''
    if (aTime !== bTime) return aTime.localeCompare(bTime)
    return a.createdAt.localeCompare(b.createdAt)
  })

  let waiting = 0
  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    const item = ordered[index]
    const inbound = customerNames.some((name) => namesMatch(item.senderName, name))
    if (!inbound) break
    if (readAt && item.createdAt <= readAt) break
    waiting += 1
  }

  const colleagueUnread = communications.filter((item) => {
    if (item.authorId === userId) return false
    if (customerNames.some((name) => namesMatch(item.senderName, name))) return false
    if (!readAt) return true
    return item.createdAt > readAt
  }).length

  return waiting + colleagueUnread
}
