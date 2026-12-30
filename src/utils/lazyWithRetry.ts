import { lazy, type ComponentType } from 'react'
import { reportClientLog } from './logger'

const CHUNK_RELOAD_KEY = 'mareme_admin_chunk_reload_at'
const RELOAD_COOLDOWN_MS = 15_000

function triggerSingleReload(reason: string): void {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0')
    if (Date.now() - last < RELOAD_COOLDOWN_MS) return
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()))
  } catch {
    // Ignore storage failures in restricted contexts.
  }
  reportClientLog({
    level: 'warn',
    category: 'chunk_reload',
    message: reason,
  })
  window.location.reload()
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      return await importer()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (/dynamically imported module|Loading chunk|Importing a module script failed/i.test(msg)) {
        triggerSingleReload(msg)
      }
      throw err
    }
  })
}
