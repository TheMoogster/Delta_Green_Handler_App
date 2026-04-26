import { useEffect } from 'react'

/**
 * Register a global keydown handler. Matches only if the combo is exactly
 * the spec (no extra modifiers). Ignores shortcuts while typing in text
 * inputs unless allowInInputs is set.
 */
export interface ShortcutSpec {
  key: string // case-insensitive
  ctrl?: boolean
  meta?: boolean
  shift?: boolean
  alt?: boolean
  allowInInputs?: boolean
}

export function useShortcut(spec: ShortcutSpec, handler: (e: KeyboardEvent) => void): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!spec.allowInInputs) {
        const t = e.target as HTMLElement | null
        if (t) {
          const tag = t.tagName
          if (tag === 'INPUT' || tag === 'TEXTAREA' || t.isContentEditable) return
        }
      }
      if (e.key.toLowerCase() !== spec.key.toLowerCase()) return
      if (!!spec.ctrl !== e.ctrlKey) return
      if (!!spec.meta !== e.metaKey) return
      if (!!spec.shift !== e.shiftKey) return
      if (!!spec.alt !== e.altKey) return
      handler(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [spec.key, spec.ctrl, spec.meta, spec.shift, spec.alt, spec.allowInInputs, handler])
}

/** On Windows/Linux use Ctrl, on macOS use Cmd — for mod+key shortcuts. */
export function platformMod(): { ctrl: boolean; meta: boolean } {
  const isMac = navigator.platform.toLowerCase().includes('mac')
  return { ctrl: !isMac, meta: isMac }
}
