import { useEffect, type RefObject } from 'react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

let activeScrollLocks = 0
let savedBodyOverflow = ''

function lockBodyScroll() {
  if (activeScrollLocks === 0) {
    savedBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  activeScrollLocks += 1
}

function unlockBodyScroll() {
  activeScrollLocks = Math.max(0, activeScrollLocks - 1)
  if (activeScrollLocks === 0) {
    document.body.style.overflow = savedBodyOverflow
  }
}

interface UseModalA11yOptions {
  isOpen: boolean
  onClose?: () => void
  containerRef: RefObject<HTMLElement | null>
  closeOnEscape?: boolean
  lockScroll?: boolean
}

export function useModalA11y({
  isOpen,
  onClose,
  containerRef,
  closeOnEscape = true,
  lockScroll = true,
}: UseModalA11yOptions) {
  useEffect(() => {
    if (!isOpen) return

    const previouslyFocused = document.activeElement as HTMLElement | null
    if (lockScroll) lockBodyScroll()

    const container = containerRef.current
    if (container && !container.contains(document.activeElement)) {
      const focusables = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      const target = focusables[0] ?? container
      target.focus({ preventScroll: true })
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEscape && onClose) {
        e.stopPropagation()
        onClose()
        return
      }

      if (e.key === 'Tab' && containerRef.current) {
        const focusables = Array.from(
          containerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null || el === document.activeElement)

        if (focusables.length === 0) {
          e.preventDefault()
          return
        }

        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        const active = document.activeElement as HTMLElement | null

        if (e.shiftKey) {
          if (!active || active === first || !containerRef.current.contains(active)) {
            e.preventDefault()
            last.focus()
          }
        } else if (!active || active === last || !containerRef.current.contains(active)) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (lockScroll) unlockBodyScroll()
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus({ preventScroll: true })
      }
    }
  }, [isOpen, onClose, containerRef, closeOnEscape, lockScroll])
}
