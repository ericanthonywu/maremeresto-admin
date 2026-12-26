import React, { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useAdminWebSocket } from '../context/AdminWebSocketContext'
import { useNotifications } from '../context/NotificationContext'
import { NotificationBell } from './NotificationBell'
import { NewOrderToasts } from './NewOrderToasts'
import { adminApi } from '../api/client'

interface NavItem {
  name: string
  path: string
  icon: string
  badge?: number
}

export const AdminLayout: React.FC = () => {
  const {
    user,
    logout,
    isOwner,
    branches,
    activeBranchId,
    setActiveBranchId,
    activeBranch,
    dashboardScope,
    setDashboardScope,
  } = useAuth()
  const { isConnected } = useAdminWebSocket()
  const { unreadCount, setUnreadCount, desktopPermission, requestDesktopPermission, testAlert } = useNotifications()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [dismissedNoticeBanner, setDismissedNoticeBanner] = useState(
    () => sessionStorage.getItem('dismissed_notif_banner') === '1'
  )

  // Seed the unread badge from the database so a reload does not reset it.
  // Scoped to the outlet in view — an owner switching outlets otherwise kept
  // seeing the same (network-wide) count no matter which one was selected.
  useEffect(() => {
    if (!activeBranchId && !isOwner) return

    let cancelled = false
    adminApi
      .getOrders({ status: 'pending', limit: 1, branch_id: isOwner ? (activeBranchId ?? undefined) : undefined })
      .then((res) => {
        if (!cancelled) setUnreadCount(res.unread)
      })
      .catch(() => {
        /* the badge is not worth an error banner */
      })

    return () => {
      cancelled = true
    }
  }, [activeBranchId, isOwner, setUnreadCount])

  useEffect(() => setMobileMenuOpen(false), [location.pathname])

  useEffect(() => {
    if (!mobileMenuOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [mobileMenuOpen])

  const navItems: NavItem[] = [
    { name: 'Dashboard', path: '/dashboard', icon: 'fa-solid fa-chart-line' },
    { name: 'Pesanan', path: '/orders', icon: 'fa-solid fa-receipt', badge: unreadCount },
    { name: 'Rating & Ulasan', path: '/feedback', icon: 'fa-solid fa-star' },
    { name: 'Kelola Menu', path: '/menu', icon: 'fa-solid fa-utensils' },
    { name: 'Pengaturan', path: '/settings', icon: 'fa-solid fa-sliders' },
  ]

  const activeTitle = useMemo(
    () => navItems.find((n) => location.pathname.startsWith(n.path))?.name ?? 'Dashboard',
    [location.pathname]
  )

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
      isActive
        ? 'bg-brand-600/90 text-white shadow-md shadow-brand-900/40 ring-1 ring-brand-400/30'
        : 'text-stone-400 hover:bg-stone-800/80 hover:text-stone-100'
    }`

  // User initials avatar
  const userInitials = user?.name
    ? user.name
        .split(' ')
        .slice(0, 2)
        .map((n) => n[0])
        .join('')
        .toUpperCase()
    : 'U'

  const sidebarContent = (
    <>
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {/* Brand header */}
        <div className="p-5 border-b border-stone-800/80 flex items-center gap-3.5 bg-stone-900/40">
          <img
            src="/logo.png"
            alt="Mareme Group logo"
            width={1040}
            height={708}
            decoding="async"
            className="h-10 w-auto object-contain shrink-0"
          />
          <div className="min-w-0">
            <span className="font-bold text-base block text-white leading-tight tracking-wide uppercase">MAREMÈ</span>
            <span className="inline-flex items-center gap-1 text-[10px] text-amber-400 font-bold uppercase tracking-wider mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
              {isOwner ? 'HQ Portal' : 'Outlet Portal'}
            </span>
          </div>
        </div>

        {/* User Profile info card */}
        <div className="p-4 mx-3 my-3 bg-stone-950/80 rounded-2xl border border-stone-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-stone-800 text-stone-200 font-extrabold text-xs flex items-center justify-center shrink-0 border border-stone-700">
              {userInitials}
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold text-white block truncate">{user?.name}</span>
              <span className="text-[10px] text-stone-400 font-mono block truncate">{user?.phone}</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Link
              to="/settings?tab=security"
              title="Keamanan & Ubah Password"
              className="w-7 h-7 flex items-center justify-center rounded-lg bg-stone-900 border border-stone-800 text-stone-400 hover:text-amber-400 hover:border-stone-700 transition-colors"
            >
              <i className="fa-solid fa-key text-[10px]" aria-hidden="true"></i>
            </Link>
            <div
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-stone-900 border border-stone-800 shrink-0"
              title={isConnected ? 'Terhubung ke server pesanan (WebSocket)' : 'Terputus dari server pesanan'}
            >
              <span
                className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'}`}
                aria-hidden="true"
              ></span>
              <span className="text-[10px] text-stone-300 font-mono font-bold uppercase">
                {isConnected ? 'Live' : 'Off'}
              </span>
            </div>
          </div>
        </div>

        {/* Outlet switcher. On Dashboard, the owner can switch directly between
            whole-network view and any specific outlet without conflicting headers. */}
        {isOwner && branches.length > 0 && (
          <div className="px-6 py-4 border-b border-stone-800 space-y-1.5">
            <label
              htmlFor="branch-switcher"
              className="text-[10px] font-bold uppercase tracking-wider text-stone-500"
            >
              {location.pathname.startsWith('/dashboard') ? 'Cakupan dashboard' : 'Outlet aktif'}
            </label>
            <select
              id="branch-switcher"
              value={
                location.pathname.startsWith('/dashboard') && dashboardScope === 'network'
                  ? '__network__'
                  : (activeBranchId ?? '')
              }
              onChange={(e) => {
                const val = e.target.value
                if (val === '__network__') {
                  setDashboardScope('network')
                  return
                }
                setActiveBranchId(val)
                if (location.pathname.startsWith('/dashboard')) {
                  setDashboardScope('branch')
                }
              }}
              className="w-full bg-stone-800 border border-stone-700 text-white text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-brand-500"
            >
              {location.pathname.startsWith('/dashboard') && branches.length > 1 && (
                <option value="__network__">Semua Outlet (Jaringan)</option>
              )}
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.is_open_now ? '' : ' (tutup)'}
                </option>
              ))}
            </select>
          </div>
        )}

        {!isOwner && activeBranch && (
          <div className="px-6 py-4 border-b border-stone-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
              Outlet
            </span>
            <span className="text-xs font-bold text-white block truncate">{activeBranch.name}</span>
            <span
              className={`text-[10px] font-bold ${
                activeBranch.is_open_now ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {activeBranch.is_open_now ? 'Buka' : 'Tutup'}
              {activeBranch.today_hours ? ` · ${activeBranch.today_hours}` : ''}
            </span>
          </div>
        )}

        <nav className="p-4 space-y-1" aria-label="Menu utama">
          {navItems.map((item) => (
            <NavLink key={item.path} to={item.path} className={navLinkClass}>
              <span className="flex items-center gap-3 min-w-0">
                <i className={`${item.icon} w-4 text-center shrink-0`} aria-hidden="true"></i>
                <span className="truncate">{item.name}</span>
              </span>
              {item.badge ? (
                <span className="bg-red-600 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-full min-w-5 text-center shrink-0">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              ) : null}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="p-4 border-t border-stone-800">
        <button
          onClick={logout}
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold text-stone-300 hover:bg-red-900/40 hover:text-red-200 transition-colors"
        >
          <i className="fa-solid fa-arrow-right-from-bracket w-4 text-center" aria-hidden="true"></i>
          <span>Keluar</span>
        </button>
      </div>
    </>
  )

  return (
    <div className="min-h-dvh bg-[#f5f3ef] text-stone-800">
      <a
        href="#admin-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:px-4 focus:py-2 focus:bg-brand-600 focus:text-white focus:rounded-xl focus:font-bold focus:text-xs focus:shadow-lg focus:outline-none"
      >
        Langsung ke konten utama
      </a>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-64 bg-stone-900 text-white flex-col justify-between shrink-0 fixed inset-y-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <>
          <div
            className="lg:hidden fixed inset-0 bg-black/60 z-40"
            onClick={() => setMobileMenuOpen(false)}
            role="presentation"
          />
          <aside className="lg:hidden fixed inset-y-0 left-0 w-72 bg-stone-900 text-white flex flex-col justify-between z-50 shadow-2xl">
            {sidebarContent}
          </aside>
        </>
      )}

      <div className="lg:ml-64 flex flex-col min-h-dvh">
        {/* Top bar */}
        <header className="sticky top-0 z-20 bg-white border-b border-stone-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu"
              className="lg:hidden p-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700"
            >
              <i className="fa-solid fa-bars" aria-hidden="true"></i>
            </button>

            <div className="min-w-0">
              <h2 className="font-bold text-sm text-stone-900 truncate">
                {activeTitle}
              </h2>
              {isOwner && location.pathname.startsWith('/dashboard') && dashboardScope === 'network' ? (
                <p className="text-[11px] text-stone-500 truncate">
                  Seluruh jaringan ({branches.length} outlet)
                </p>
              ) : activeBranch ? (
                <p className="text-[11px] text-stone-500 truncate flex items-center gap-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      activeBranch.is_open_now ? 'bg-emerald-500' : 'bg-red-400'
                    }`}
                    aria-hidden="true"
                  ></span>
                  <span className="truncate">{activeBranch.name}</span>
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationBell />
            <Link
              to="/orders"
              className="hidden sm:inline-flex items-center gap-2 px-3 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold transition-colors"
            >
              <i className="fa-solid fa-receipt" aria-hidden="true"></i>
              <span>Pesanan</span>
            </Link>
          </div>
        </header>

        {desktopPermission === 'default' && !dismissedNoticeBanner && (
          <div className="bg-gradient-to-r from-amber-600 via-brand-600 to-amber-700 text-white px-4 sm:px-6 py-2.5 shadow-sm flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <i className="fa-solid fa-bell text-amber-200 text-sm shrink-0 animate-bounce" aria-hidden="true"></i>
              <span className="font-medium truncate sm:whitespace-normal">
                Aktifkan notifikasi browser dan suara agar langsung menerima pemberitahuan setiap ada pesanan masuk.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={async () => {
                  testAlert()
                  await requestDesktopPermission()
                }}
                className="px-3 py-1 bg-white text-stone-900 font-bold rounded-xl hover:bg-amber-50 text-xs shadow transition-colors transition-transform active:scale-95"
              >
                Aktifkan
              </button>
              <button
                onClick={() => {
                  setDismissedNoticeBanner(true)
                  sessionStorage.setItem('dismissed_notif_banner', '1')
                }}
                className="text-white/80 hover:text-white p-1 rounded-lg"
                aria-label="Tutup"
              >
                <i className="fa-solid fa-xmark text-sm" aria-hidden="true"></i>
              </button>
            </div>
          </div>
        )}

        <main id="admin-main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 outline-none">
          <Outlet />
        </main>
      </div>

      {/* Rendered here so new-order toasts appear on every admin page. */}
      <NewOrderToasts />
    </div>
  )
}
