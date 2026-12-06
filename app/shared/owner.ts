// The owner key: an anonymous account. A random UUID made in the browser the
// first time it is needed (a purchase, a gift), kept in localStorage and sent
// to the API in the x-owner-key header. Whoever has the key owns its frames
// and gifts, so it is shown to the visitor to save, and can be typed in on
// another device. The API only stores its hash.

export const OWNER_HEADER = 'x-owner-key'
const KEY = 'rm.owner'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** A pasted key, tidied up: spaces, case and quotes don't matter. Null if not a key. */
export function parseOwnerKey(raw: string | null | undefined): string | null {
  const k = String(raw ?? '').trim().replace(/^["'<]+|["'>]+$/g, '').toLowerCase()
  return UUID_V4.test(k) ? k : null
}

/** A new random key (UUID v4). */
export function newOwnerKey(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const b = random(16)
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** The key this browser has, or null if it never needed one. */
export function readOwnerKey(): string | null {
  try {
    return parseOwnerKey(localStorage.getItem(KEY))
  } catch {
    return null // private mode or no storage
  }
}

/** The key this browser has, made now if it has none. */
export function ownerKey(): string {
  const have = readOwnerKey()
  if (have) return have
  const k = newOwnerKey()
  try { localStorage.setItem(KEY, k) } catch { /* private mode: works for this page only */ }
  return k
}

/** Use a key brought from another device. False if it isn't a key. */
export function setOwnerKey(raw: string): boolean {
  const k = parseOwnerKey(raw)
  if (!k) return false
  try { localStorage.setItem(KEY, k) } catch { return false }
  return true
}
