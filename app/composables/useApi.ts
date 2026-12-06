import { OWNER_HEADER, ownerKey, readOwnerKey } from '~/shared/owner'

export class ApiError extends Error {
  status: number
  body: Record<string, unknown>
  constructor(status: number, body: Record<string, unknown>) {
    super(String(body.error ?? `HTTP ${status}`))
    this.status = status
    this.body = body
  }
}

/**
 * Talks to remember-me-api. With no NUXT_PUBLIC_API_BASE the site runs on
 * demo data and `live` is false.
 */
export function useApi() {
  const base = String(useRuntimeConfig().public.apiBase || '').replace(/\/+$/, '')
  const live = base !== ''

  async function request<T>(path: string, init?: RequestInit & { timeoutMs?: number }): Promise<T> {
    const ctrl = new AbortController()
    // A sleeping free-tier server can take about a minute to wake up.
    const timer = setTimeout(() => ctrl.abort(), init?.timeoutMs ?? 90_000)
    try {
      const res = await fetch(`${base}${path}`, {
        ...init,
        signal: ctrl.signal,
        // A JSON content type only with a body: the API refuses an empty JSON body.
        headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...(init?.headers ?? {}) },
      })
      const text = await res.text()
      const body = text ? JSON.parse(text) : {}
      if (!res.ok) throw new ApiError(res.status, body)
      return body as T
    } finally {
      clearTimeout(timer)
    }
  }

  /** The owner key header (see shared/owner.ts): made on first use. */
  const owner = (): Record<string, string> => ({ [OWNER_HEADER]: ownerKey() })
  /** The owner key header only if this browser already has a key. */
  const ownerIfAny = (): Record<string, string> => {
    const k = readOwnerKey()
    return k ? { [OWNER_HEADER]: k } : {}
  }

  return {
    live,
    base,
    owner,
    ownerIfAny,
    get: <T>(path: string, headers?: Record<string, string>) => request<T>(path, { headers }),
    post: <T>(path: string, body: unknown, headers?: Record<string, string>) =>
      request<T>(path, { method: 'POST', body: JSON.stringify(body), headers }),
    put: <T>(path: string, body: unknown, headers?: Record<string, string>) =>
      request<T>(path, { method: 'PUT', body: JSON.stringify(body), headers }),
    del: <T>(path: string, headers?: Record<string, string>) => request<T>(path, { method: 'DELETE', headers }),
  }
}
