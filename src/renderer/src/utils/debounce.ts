/** Trailing-edge debounce. Returns both the debounced fn and a flush helper. */
export function debounce<A extends unknown[]>(
  fn: (...args: A) => void | Promise<void>,
  ms: number
): { call: (...args: A) => void; flush: () => void; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null
  let lastArgs: A | null = null

  const run = (): void => {
    if (lastArgs) {
      const args = lastArgs
      lastArgs = null
      timer = null
      void fn(...args)
    }
  }

  return {
    call(...args: A) {
      lastArgs = args
      if (timer) clearTimeout(timer)
      timer = setTimeout(run, ms)
    },
    flush() {
      if (timer) {
        clearTimeout(timer)
        timer = null
        run()
      }
    },
    cancel() {
      if (timer) clearTimeout(timer)
      timer = null
      lastArgs = null
    }
  }
}
