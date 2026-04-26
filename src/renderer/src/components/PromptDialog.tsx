import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState
} from 'react'

/**
 * In-app replacement for window.prompt(), which Electron doesn't implement.
 * Promise-based: `await prompt({ ... })` returns the entered string, or null
 * if the user cancelled.
 *
 * Only one prompt can be open at a time; callers that need two values in
 * sequence (e.g. "bond name" then "bond score") simply `await` twice.
 */

export interface PromptOptions {
  title?: string
  message?: string
  placeholder?: string
  defaultValue?: string
  okLabel?: string
  /** If true, use a multi-line textarea instead of a single-line input. */
  multiline?: boolean
  /** Optional validator: return a string for error, undefined if OK. */
  validate?(value: string): string | undefined
}

interface PromptCtx {
  prompt(opts: PromptOptions): Promise<string | null>
}

const Ctx = createContext<PromptCtx | null>(null)

export function usePrompt(): PromptCtx['prompt'] {
  const v = useContext(Ctx)
  if (!v) throw new Error('usePrompt must be used inside <PromptProvider>')
  return v.prompt
}

interface Pending {
  opts: PromptOptions
  resolve(value: string | null): void
}

export function PromptProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [pending, setPending] = useState<Pending | null>(null)

  const prompt = useCallback<PromptCtx['prompt']>(
    (opts) =>
      new Promise((resolve) => {
        setPending({ opts, resolve })
      }),
    []
  )

  const close = useCallback(
    (value: string | null) => {
      pending?.resolve(value)
      setPending(null)
    },
    [pending]
  )

  return (
    <Ctx.Provider value={{ prompt }}>
      {children}
      {pending && <PromptModal opts={pending.opts} onClose={close} />}
    </Ctx.Provider>
  )
}

function PromptModal({
  opts,
  onClose
}: {
  opts: PromptOptions
  onClose(value: string | null): void
}): React.ReactElement {
  const [value, setValue] = useState(opts.defaultValue ?? '')
  const [err, setErr] = useState<string | undefined>(undefined)
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)

  // Focus + select-all synchronously once the input is attached. Doing this in
  // useLayoutEffect (not useEffect + setTimeout) avoids losing focus to whatever
  // element was focused before the modal opened (Tiptap, sidebar button, etc).
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.focus()
    try {
      el.select()
    } catch {
      /* select() is fine to fail silently */
    }
  }, [])

  const submit = (): void => {
    const v = value
    if (opts.validate) {
      const e = opts.validate(v)
      if (e) {
        setErr(e)
        return
      }
    }
    onClose(v)
  }

  const onKeyDown = (e: React.KeyboardEvent): void => {
    // Stop propagation so window-level shortcut handlers (Ctrl+K etc) can never
    // preventDefault our typing, and so SceneView/NotesEditor keydowns stay out.
    e.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose(null)
      return
    }
    if (e.key === 'Enter' && !opts.multiline) {
      e.preventDefault()
      submit()
      return
    }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && opts.multiline) {
      e.preventDefault()
      submit()
    }
  }

  // Backdrop: clicking outside cancels. We use onMouseDown (not onClick) to
  // avoid a race where a mouseup lands on the modal but the click target is
  // the backdrop, which would close while typing.
  const onBackdropMouseDown = (e: React.MouseEvent): void => {
    if (e.target === e.currentTarget) onClose(null)
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/60 p-4 pt-32"
      onMouseDown={onBackdropMouseDown}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {opts.title && (
          <div className="border-b border-slate-800 px-4 py-2 text-sm font-semibold text-amber-200">
            {opts.title}
          </div>
        )}
        <div className="space-y-3 px-4 py-3">
          {opts.message && (
            <p className="text-xs text-slate-400">{opts.message}</p>
          )}
          {opts.multiline ? (
            <textarea
              ref={(el) => {
                inputRef.current = el
              }}
              autoFocus
              value={value}
              onChange={(e) => {
                setValue(e.target.value)
                setErr(undefined)
              }}
              onKeyDown={onKeyDown}
              placeholder={opts.placeholder}
              rows={5}
              className="w-full resize-none rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
            />
          ) : (
            <input
              ref={(el) => {
                inputRef.current = el
              }}
              autoFocus
              value={value}
              onChange={(e) => {
                setValue(e.target.value)
                setErr(undefined)
              }}
              onKeyDown={onKeyDown}
              placeholder={opts.placeholder}
              className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
            />
          )}
          {err && <p className="text-xs text-rose-400">{err}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-800 bg-slate-900/70 px-4 py-2">
          <button
            onClick={() => onClose(null)}
            className="rounded px-3 py-1 text-sm text-slate-300 hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            onClick={submit}
            className="rounded bg-amber-600 px-3 py-1 text-sm font-semibold text-slate-950 hover:bg-amber-500"
          >
            {opts.okLabel ?? 'OK'}
          </button>
        </div>
        <div className="border-t border-slate-800 bg-slate-950/50 px-4 py-1 text-[10px] text-slate-600">
          {opts.multiline ? 'Ctrl/Cmd+Enter to accept · Esc to cancel' : 'Enter to accept · Esc to cancel'}
        </div>
      </div>
    </div>
  )
}
