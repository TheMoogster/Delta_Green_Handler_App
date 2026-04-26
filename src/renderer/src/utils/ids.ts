/** Deterministic slug + random ID helpers. */

export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || `id-${Math.random().toString(36).slice(2, 8)}`
  )
}

export function makeId(prefix?: string): string {
  const core = Math.random().toString(36).slice(2, 10)
  return prefix ? `${prefix}-${core}` : core
}

export function uniqueId(existing: Iterable<string>, seed: string): string {
  const taken = new Set(existing)
  let candidate = slugify(seed)
  if (!taken.has(candidate)) return candidate
  let n = 2
  while (taken.has(`${candidate}-${n}`)) n++
  return `${candidate}-${n}`
}
