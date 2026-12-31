import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocale } from '../../context/LocaleContext'
import { EMOJI_CATEGORIES, loadRecentEmojis, rememberEmoji } from '../../lib/emojis'
import { cn } from '../../lib/utils'
import type { MessageKey } from '../../i18n'

interface Props {
  onPick: (emoji: string) => void
}

function emojiCategoryKey(id: string): MessageKey {
  return `emoji.${id}` as MessageKey
}

export function EmojiPicker({ onPick }: Props) {
  const { t } = useLocale()
  const [recent, setRecent] = useState<string[]>(() => loadRecentEmojis())
  const [categoryId, setCategoryId] = useState<string>(recent.length > 0 ? 'recent' : 'smileys')
  const rootRef = useRef<HTMLDivElement>(null)

  const categories = useMemo(() => {
    const items: Array<{ id: string; emojis: readonly string[] }> = []
    if (recent.length > 0) items.push({ id: 'recent', emojis: recent })
    items.push(...EMOJI_CATEGORIES.map((category) => ({ id: category.id, emojis: category.emojis })))
    return items
  }, [recent])

  const active = categories.find((item) => item.id === categoryId) ?? categories[0]

  useEffect(() => {
    if (!categories.some((item) => item.id === categoryId)) {
      setCategoryId(categories[0]?.id ?? 'smileys')
    }
  }, [categories, categoryId])

  function pick(emoji: string) {
    setRecent(rememberEmoji(emoji))
    onPick(emoji)
  }

  return (
    <div
      ref={rootRef}
      className="mb-2 rounded-md border border-border bg-surface p-2"
      role="dialog"
      aria-label={t('emoji.picker')}
    >
      <div className="mb-2 flex gap-1 overflow-x-auto pb-1">
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => setCategoryId(category.id)}
            className={cn(
              'shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold uppercase tracking-wide',
              category.id === active?.id
                ? 'bg-teal-fill text-on-teal'
                : 'bg-surface-raised text-ink-muted hover:text-ink',
            )}
          >
            {t(emojiCategoryKey(category.id))}
          </button>
        ))}
      </div>
      <div className="grid max-h-56 grid-cols-6 gap-1 overflow-y-auto sm:grid-cols-8">
        {(active?.emojis ?? []).map((emoji) => (
          <button
            key={`${active?.id}-${emoji}`}
            type="button"
            aria-label={t('emoji.insert', { emoji })}
            onClick={() => pick(emoji)}
            className="flex h-12 items-center justify-center rounded-md hover:bg-teal-soft"
          >
            <span className="text-[2rem] leading-none">{emoji}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
