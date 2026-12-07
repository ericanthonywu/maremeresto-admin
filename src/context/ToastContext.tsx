import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

export type ToastType = 'success' | 'error' | 'info'

export interface ToastItem {
  id: string
  type: ToastType
  message: string
}

interface ToastContextType {
  toasts: ToastItem[]
  showToast: (type: ToastType, message: string, durationMs?: number) => void
  dismissToast: (id: string) => void
  toast: {
    success: (message: string, durationMs?: number) => void
    error: (message: string, durationMs?: number) => void
    info: (message: string, durationMs?: number) => void
  }
}

const DEFAULT_DURATION_MS = 4000

const ToastContext = createContext<ToastContextType | undefined>(undefined)

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const timersRef = useRef<Map<string, number>>(new Map())

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      timersRef.current.delete(id)
    }
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    (type: ToastType, message: string, durationMs = DEFAULT_DURATION_MS) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      setToasts((prev) => [...prev, { id, type, message }].slice(-5))

      if (durationMs > 0) {
        const timer = window.setTimeout(() => {
          timersRef.current.delete(id)
          setToasts((prev) => prev.filter((item) => item.id !== id))
        }, durationMs)
        timersRef.current.set(id, timer)
      }
    },
    []
  )

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      timers.clear()
    }
  }, [])

  const toast = useMemo(
    () => ({
      success: (message: string, durationMs?: number) => showToast('success', message, durationMs),
      error: (message: string, durationMs?: number) => showToast('error', message, durationMs),
      info: (message: string, durationMs?: number) => showToast('info', message, durationMs),
    }),
    [showToast]
  )

  const value = useMemo(
    () => ({ toasts, showToast, dismissToast, toast }),
    [toasts, showToast, dismissToast, toast]
  )

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>
}

export const useToast = () => {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within a ToastProvider')
  return ctx
}
