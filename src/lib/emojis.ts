export const EMOJI_CATEGORIES = [
  {
    id: 'smileys',
    label: 'Smileys',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '😉',
      '😊', '😇', '🥰', '😍', '🤩', '😘', '😋', '😜', '🤪', '🤗',
      '🤔', '🤨', '😐', '😑', '😶', '🙄', '😏', '😣', '😥', '😮',
      '😯', '😪', '😫', '🥱', '😴', '😌', '😛', '😓', '😕', '🙃',
      '🫠', '😲', '☹️', '🙁', '😖', '😞', '😟', '😤', '😢', '😭',
      '😦', '😧', '😨', '😩', '🤯', '😬', '😰', '😱', '🥵', '🥶',
      '😳', '🥳', '😎', '🤓', '🧐',
    ],
  },
  {
    id: 'gestures',
    label: 'Gestures',
    emojis: [
      '👍', '👎', '👏', '🙌', '🤝', '🙏', '✌️', '🤞', '🤟', '🤘',
      '👌', '🤌', '👈', '👉', '👆', '👇', '☝️', '✋', '🤚', '🖐️',
      '🖖', '👋', '🤙', '💪', '🦾', '✍️', '💅', '🤳',
    ],
  },
  {
    id: 'work',
    label: 'Work',
    emojis: [
      '✅', '❌', '⚠️', '❗', '❓', '💯', '🔥', '⭐', '✨', '🎉',
      '📌', '📍', '📝', '📋', '📁', '📂', '📎', '📷', '📸', '🎥',
      '🔨', '🛠️', '🔧', '🪛', '🪚', '🪜', '🧱', '🏠', '🏡', '🏗️',
      '🚧', '🧰', '🦺', '👷', '👷‍♀️', '🚛', '🚚', '📦', '🔑', '💡',
      '⏰', '📅', '📞', '💬', '👀', '🫡',
    ],
  },
  {
    id: 'nature',
    label: 'Nature',
    emojis: [
      '☀️', '🌤️', '⛅', '🌧️', '⛈️', '❄️', '🌈', '🌙', '💧', '🌊',
      '🌲', '🌳', '🌴', '🌵', '🌸', '🌼', '🌻', '🍀', '🐶', '🐱',
    ],
  },
  {
    id: 'food',
    label: 'Food',
    emojis: [
      '☕', '🍵', '🥤', '🍺', '🍕', '🍔', '🌮', '🌯', '🥗', '🍎',
      '🍌', '🍓', '🍩', '🍪', '🎂',
    ],
  },
] as const

export type EmojiCategoryId = (typeof EMOJI_CATEGORIES)[number]['id']

const RECENT_KEY = 'britton-field-recent-emojis'
const RECENT_LIMIT = 24

export function loadRecentEmojis(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === 'string').slice(0, RECENT_LIMIT)
  } catch {
    return []
  }
}

export function rememberEmoji(emoji: string): string[] {
  const next = [emoji, ...loadRecentEmojis().filter((item) => item !== emoji)].slice(0, RECENT_LIMIT)
  localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  return next
}
