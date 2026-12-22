import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { getSupabase } from '../lib/supabase/client'
import { useAuth } from './AuthContext'

const PRESENCE_TOPIC = 'field-online'

interface PresenceContextValue {
  onlineIds: Set<string>
  isOnline: (userId: string) => boolean
}

const PresenceContext = createContext<PresenceContextValue | null>(null)

export function PresenceProvider({ children }: { children: ReactNode }) {
  const { configured, session, profile } = useAuth()
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!configured || !session?.user || !profile?.active) {
      setOnlineIds(new Set())
      return
    }

    const supabase = getSupabase()
    if (!supabase) return

    const userId = session.user.id
    const channel = supabase.channel(PRESENCE_TOPIC, {
      config: {
        private: true,
        presence: { key: userId },
      },
    })

    const sync = () => {
      setOnlineIds(new Set(Object.keys(channel.presenceState())))
    }

    channel.on('presence', { event: 'sync' }, sync)
    channel.on('presence', { event: 'join' }, sync)
    channel.on('presence', { event: 'leave' }, sync)

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        void channel.track({ user_id: userId })
      }
    })

    return () => {
      void channel.untrack()
      void supabase.removeChannel(channel)
      setOnlineIds(new Set())
    }
  }, [configured, session?.user?.id, profile?.active])

  const value = useMemo<PresenceContextValue>(
    () => ({
      onlineIds,
      isOnline: (userId: string) => onlineIds.has(userId),
    }),
    [onlineIds],
  )

  return <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>
}

export function usePresence(): PresenceContextValue {
  const ctx = useContext(PresenceContext)
  if (!ctx) throw new Error('usePresence must be used within PresenceProvider')
  return ctx
}
