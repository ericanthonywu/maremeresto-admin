import React from 'react'
import { useToast, type ToastType } from '../context/ToastContext'

const STYLES: Record<
  ToastType,
  { border: string; iconBg: string; icon: string; title: string }
> = {
  success: {
    border: 'border-l-4 border-emerald-500',
    iconBg: 'bg-emerald-100 text-emerald-700',
    icon: 'fa-solid fa-circle-check',
    title: 'Berhasil',
  },
  error: {
    border: 'border-l-4 border-red-500',
    iconBg: 'bg-red-100 text-red-700',
    icon: 'fa-solid fa-circle-exclamation',
    title: 'Gagal',
  },
  info: {
    border: 'border-l-4 border-brand-500',
    iconBg: 'bg-brand-100 text-brand-700',
    icon: 'fa-solid fa-circle-info',
    title: 'Informasi',
  },
}

export const ActionToasts: React.FC = () => {
  const { toasts, dismissToast } = useToast()

  if (toasts.length === 0) return null

  return (
    <div
      className="fixed bottom-5 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-80 space-y-2 pointer-events-none"
      role="region"
      aria-label="Notifikasi aksi"
    >
      {toasts.map((item) => {
        const style = STYLES[item.type]
        return (
          <div
            key={item.id}
            role="status"
            aria-live="polite"
            className={`pointer-events-auto bg-white ${style.border} rounded-2xl shadow-2xl border border-stone-200 p-3.5 animate-fade-in flex items-start gap-3`}
          >
            <div
              className={`w-8 h-8 rounded-xl ${style.iconBg} flex items-center justify-center shrink-0`}
              aria-hidden="true"
            >
              <i className={style.icon}></i>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
                {style.title}
              </p>
              <p className="text-xs font-semibold text-stone-800 leading-snug mt-0.5">
                {item.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              aria-label="Tutup notifikasi"
              className="text-stone-400 hover:text-stone-700 p-1 shrink-0"
            >
              <i className="fa-solid fa-xmark text-xs" aria-hidden="true"></i>
            </button>
          </div>
        )
      })}
    </div>
  )
}
