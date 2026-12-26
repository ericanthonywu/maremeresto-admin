import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useAdminWebSocket } from '../context/AdminWebSocketContext'
import { adminApi, errorMessage, formatRupiah } from '../api/client'
import type { TrafficAnalytics } from '../api/client'
import { SalesTrendChart } from '../components/charts/SalesTrendChart'
import { OrderTypeDonutChart } from '../components/charts/OrderTypeDonutChart'
import { BranchComparisonChart } from '../components/charts/BranchComparisonChart'
import { TrafficTrendChart } from '../components/charts/TrafficTrendChart'
import type { DashboardPeriod, DashboardStats, OrderStatus } from '../types'

const PERIOD_OPTIONS: Array<{ id: DashboardPeriod; label: string; short: string; ordersTime: string }> = [
  { id: 'today', label: 'Hari Ini', short: 'Hari Ini', ordersTime: 'today' },
  { id: 'yesterday', label: 'Kemarin', short: 'Kemarin', ordersTime: 'yesterday' },
  { id: '7d', label: '7 Hari', short: '7 Hari', ordersTime: '7days' },
  { id: '30d', label: '30 Hari', short: '30 Hari', ordersTime: '30days' },
  { id: 'month', label: 'Bulan Ini', short: 'Bulan Ini', ordersTime: 'month' },
]

const TRAFFIC_DAYS_OPTIONS = [1, 7, 14, 30, 90] as const

const STATUS_META: Record<OrderStatus, { label: string; cls: string; active?: boolean }> = {
  pending: { label: 'Belum Bayar', cls: 'bg-stone-100 text-stone-600 border-stone-200' },
  accepted: { label: 'Menunggu', cls: 'bg-red-50 text-red-700 border-red-200', active: true },
  preparing: { label: 'Disiapkan', cls: 'bg-amber-50 text-amber-800 border-amber-200', active: true },
  ready: { label: 'Siap', cls: 'bg-sky-50 text-sky-700 border-sky-200', active: true },
  on_the_way: { label: 'Diantar', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200', active: true },
  picked_up: { label: 'Diambil', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  delivered: { label: 'Terkirim', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  completed: { label: 'Selesai', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  cancelled: { label: 'Dibatalkan', cls: 'bg-stone-100 text-stone-500 border-stone-200' },
  rejected: { label: 'Ditolak', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  refunded: { label: 'Direfund', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
}

function orderTypeLabel(type: string): string {
  switch (type) {
    case 'delivery':
      return 'Antar'
    case 'pickup':
      return 'Ambil'
    case 'scheduled':
      return 'Pre-Order'
    default:
      return type
  }
}

function formatDateRange(from?: string, to?: string): string {
  if (!from) return ''
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number)
    if (!y || !m || !d) return iso
    return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  }
  if (!to || from === to) return fmt(from)
  return `${fmt(from)} – ${fmt(to)}`
}

function formatJakartaDayKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function formatOrderDateTimeWIB(iso: string): string {
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    const time = d.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    })
    const todayKey = formatJakartaDayKey(new Date())
    const orderKey = formatJakartaDayKey(d)
    if (orderKey === todayKey) {
      return `Hari ini, ${time} WIB`
    }
    const dateLabel = d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Asia/Jakarta',
    })
    return `${dateLabel}, ${time} WIB`
  } catch {
    return ''
  }
}

function formatClockWIB(date: Date): string {
  try {
    return date.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    })
  } catch {
    return ''
  }
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { name?: string; code?: string }
  return e.name === 'CanceledError' || e.name === 'AbortError' || e.code === 'ERR_CANCELED'
}

/** Renders a period-over-period delta, or an honest note when there is no baseline. */
const DeltaBadge: React.FC<{ value: number | null; label?: string }> = ({
  value,
  label = 'vs periode sebelumnya',
}) => {
  if (value === null || !Number.isFinite(value)) {
    return (
      <span className="text-[10px] text-stone-500 font-medium inline-block mt-2">
        Belum ada pembanding
      </span>
    )
  }

  const rising = value >= 0
  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full mt-2 ${
        rising
          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
          : 'bg-red-50 text-red-700 border border-red-200'
      }`}
    >
      <i
        className={`fa-solid ${rising ? 'fa-arrow-up' : 'fa-arrow-down'} text-[8px]`}
        aria-hidden="true"
      ></i>
      {rising ? '+' : ''}
      {value.toFixed(1)}% {label}
    </span>
  )
}

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate()
  const {
    user,
    isOwner,
    activeBranchId,
    setActiveBranchId,
    activeBranch,
    branches,
    dashboardScope,
    setDashboardScope,
    refreshBranches,
  } = useAuth()
  const { subscribeToOrders, subscribeToStatusUpdates } = useAdminWebSocket()

  const [period, setPeriod] = useState<DashboardPeriod>('today')
  const [salesMetric, setSalesMetric] = useState<'revenue' | 'net_sales'>('revenue')
  const [trafficDays, setTrafficDays] = useState<(typeof TRAFFIC_DAYS_OPTIONS)[number]>(30)

  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [traffic, setTraffic] = useState<TrafficAnalytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [trafficLoading, setTrafficLoading] = useState(false)
  const [trafficError, setTrafficError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  const statsAbortRef = useRef<AbortController | null>(null)
  const trafficAbortRef = useRef<AbortController | null>(null)

  const canViewTraffic = isOwner || user?.role === 'branch_admin'
  const isNetworkView = isOwner && dashboardScope === 'network'
  const scopedBranchId = isNetworkView ? undefined : (activeBranchId ?? undefined)
  const scopeQuery = isNetworkView ? '&scope=all' : ''

  const activePeriodMeta = useMemo(
    () => PERIOD_OPTIONS.find((p) => p.id === period) ?? PERIOD_OPTIONS[0],
    [period]
  )

  const loadStats = useCallback(
    async (silent = false) => {
      if (!isOwner && !activeBranchId) {
        setLoading(false)
        return
      }
      statsAbortRef.current?.abort()
      const controller = new AbortController()
      statsAbortRef.current = controller

      if (silent) setRefreshing(true)
      else setLoading(true)
      setError(null)

      try {
        const data = isOwner
          ? await adminApi.getOwnerDashboard(scopedBranchId, period, controller.signal)
          : await adminApi.getBranchDashboard(activeBranchId!, period, controller.signal)

        if (controller.signal.aborted) return
        setStats(data)
        setLastUpdated(new Date())
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) return
        setError(errorMessage(err, 'Gagal memuat statistik dashboard.'))
      } finally {
        if (statsAbortRef.current === controller) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [isOwner, scopedBranchId, activeBranchId, period]
  )

  const loadTraffic = useCallback(async () => {
    if (!canViewTraffic) return
    if (!isOwner && !activeBranchId) return
    trafficAbortRef.current?.abort()
    const controller = new AbortController()
    trafficAbortRef.current = controller

    setTrafficLoading(true)
    setTrafficError(null)
    try {
      const data = await adminApi.getTrafficAnalytics(trafficDays, scopedBranchId, controller.signal)
      if (controller.signal.aborted) return
      setTraffic(data)
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return
      setTrafficError(errorMessage(err, 'Gagal memuat data traffic & QR.'))
    } finally {
      if (trafficAbortRef.current === controller) {
        setTrafficLoading(false)
      }
    }
  }, [canViewTraffic, isOwner, activeBranchId, trafficDays, scopedBranchId])

  useEffect(() => {
    void loadStats(false)
    return () => {
      statsAbortRef.current?.abort()
    }
  }, [loadStats])

  useEffect(() => {
    void loadTraffic()
    return () => {
      trafficAbortRef.current?.abort()
    }
  }, [loadTraffic])

  // Keep figures live via WebSocket, debounced so bursts do not flood the API.
  const debounceRef = useRef<number | null>(null)
  useEffect(() => {
    const scheduleRefresh = () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current)
      debounceRef.current = window.setTimeout(() => {
        void loadStats(true)
      }, 600)
    }
    const unsubOrders = subscribeToOrders(scheduleRefresh)
    const unsubStatus = subscribeToStatusUpdates(scheduleRefresh)
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current)
      unsubOrders()
      unsubStatus()
    }
  }, [subscribeToOrders, subscribeToStatusUpdates, loadStats])

  const handleSelectBranchDrilldown = useCallback(
    (branchId: string) => {
      if (!isOwner) return
      setActiveBranchId(branchId)
      setDashboardScope('branch')
    },
    [isOwner, setActiveBranchId, setDashboardScope]
  )

  const handleOpenRecentOrder = useCallback(
    (orderId: string, branchId: string) => {
      if (isOwner && branchId && branchId !== activeBranchId) {
        setActiveBranchId(branchId)
      }
      navigate(`/orders?status=all&time=all&highlight=${orderId}`)
    },
    [isOwner, activeBranchId, setActiveBranchId, navigate]
  )

  const handleOpenUnavailableMenu = useCallback(() => {
    if (isNetworkView && stats?.branches?.length) {
      const currentRow = stats.branches.find((b) => b.branch_id === activeBranchId)
      if (!currentRow || currentRow.unavailable_menu_count === 0) {
        const target = stats.branches.find((b) => b.unavailable_menu_count > 0)
        if (target) setActiveBranchId(target.branch_id)
      }
    }
    navigate('/menu?availability=unavailable')
  }, [isNetworkView, stats?.branches, activeBranchId, setActiveBranchId, navigate])

  const handleOpenBranchOrders = useCallback(
    (e: React.MouseEvent, branchId: string) => {
      e.stopPropagation()
      setActiveBranchId(branchId)
      navigate('/orders?status=active&time=all')
    },
    [setActiveBranchId, navigate]
  )

  const handleOpenBranchUnavailableMenu = useCallback(
    (e: React.MouseEvent, branchId: string) => {
      e.stopPropagation()
      setActiveBranchId(branchId)
      navigate('/menu?availability=unavailable')
    },
    [setActiveBranchId, navigate]
  )

  const handleSelectPreOrder = useCallback(
    (when: 'today' | 'tomorrow' | 'upcoming') => {
      if (when === 'today') {
        navigate(`/orders?status=all&time=today&order_type=scheduled${scopeQuery}`)
      } else if (when === 'tomorrow') {
        navigate(`/orders?status=all&time=tomorrow&order_type=scheduled${scopeQuery}`)
      } else {
        navigate(`/orders?status=active&time=all&order_type=scheduled${scopeQuery}`)
      }
    },
    [navigate, scopeQuery]
  )

  const sortedBranches = useMemo(() => {
    if (!stats?.branches) return []
    return [...stats.branches].sort((a, b) => {
      const av = salesMetric === 'revenue' ? a.revenue : a.net_sales
      const bv = salesMetric === 'revenue' ? b.revenue : b.net_sales
      if (bv !== av) return bv - av
      return b.orders - a.orders
    })
  }, [stats?.branches, salesMetric])

  const scopeLabel = isNetworkView
    ? `Seluruh Jaringan (${branches.length} outlet)`
    : (activeBranch?.name ?? 'Outlet')

  const topItemMaxQty = useMemo(
    () => Math.max(1, ...(stats?.top_items ?? []).map((i) => i.quantity)),
    [stats?.top_items]
  )

  const hasAlerts =
    !loading &&
    ((stats?.pending_orders ?? 0) > 0 ||
      (stats?.unavailable_menu_count ?? 0) > 0 ||
      (stats?.order_types?.scheduled_today ?? 0) > 0 ||
      (!isNetworkView && activeBranch !== null && !activeBranch.is_open_now))

  const qrConversionPct =
    traffic && traffic.qr_unique_visitors > 0
      ? (traffic.qr_orders / traffic.qr_unique_visitors) * 100
      : 0

  const overallConversionPct =
    traffic && traffic.unique_visitors > 0
      ? (traffic.total_orders / traffic.unique_visitors) * 100
      : 0

  return (
    <div className="space-y-6">
      {/* Header & global controls */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-serif text-2xl font-bold text-stone-900">
              {isOwner ? 'Dashboard HQ' : 'Dashboard Outlet'}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                isNetworkView
                  ? 'bg-brand-50 text-brand-800 border-brand-200'
                  : activeBranch?.is_open_now
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-stone-100 text-stone-600 border-stone-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isNetworkView
                    ? 'bg-brand-500'
                    : activeBranch?.is_open_now
                      ? 'bg-emerald-500'
                      : 'bg-red-400'
                }`}
                aria-hidden="true"
              ></span>
              {scopeLabel}
              {!isNetworkView && activeBranch?.today_hours ? ` · ${activeBranch.today_hours}` : ''}
            </span>
          </div>
          <p className="text-xs text-stone-500 flex items-center gap-2 flex-wrap">
            <span>
              Halo, <span className="font-bold text-stone-800">{user?.name}</span>
            </span>
            {stats?.from && (
              <>
                <span className="text-stone-300">·</span>
                <span className="font-mono text-[11px] text-stone-500">
                  {formatDateRange(stats.from, stats.to)}
                </span>
              </>
            )}
            {lastUpdated && (
              <>
                <span className="text-stone-300">·</span>
                <span className="text-[11px] text-stone-500">
                  Diperbarui {formatClockWIB(lastUpdated)} WIB
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isOwner && branches.length > 1 && (
            <div className="flex gap-1 bg-white border border-stone-200 rounded-xl p-1 shadow-sm">
              <button
                type="button"
                onClick={() => setDashboardScope('network')}
                aria-pressed={dashboardScope === 'network'}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                  dashboardScope === 'network'
                    ? 'bg-stone-900 text-white shadow-sm'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                Jaringan
              </button>
              <button
                type="button"
                onClick={() => setDashboardScope('branch')}
                aria-pressed={dashboardScope === 'branch'}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                  dashboardScope === 'branch'
                    ? 'bg-stone-900 text-white shadow-sm'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                Per Outlet
              </button>
            </div>
          )}

          {/* Period switcher */}
          <div
            className="flex items-center gap-1 bg-white border border-stone-200 rounded-xl p-1 shadow-sm overflow-x-auto"
            role="group"
            aria-label="Pilih periode statistik"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                aria-pressed={period === opt.id}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors ${
                  period === opt.id
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                {opt.short}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              void loadStats(true)
              void loadTraffic()
              void refreshBranches()
            }}
            disabled={refreshing}
            title="Muat ulang data"
            aria-label="Muat ulang data"
            className="p-2 rounded-xl bg-white border border-stone-200 text-stone-600 hover:bg-stone-50 hover:text-stone-900 shadow-sm transition-colors disabled:opacity-60"
          >
            <i
              className={`fa-solid fa-rotate-right text-xs ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            ></i>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-xs font-semibold flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <i className="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
            {error}
          </span>
          <button type="button" onClick={() => void loadStats(false)} className="underline shrink-0 font-bold">
            Coba lagi
          </button>
        </div>
      )}

      {/* Operational alerts strip */}
      {hasAlerts && (
        <div className="flex items-center gap-2.5 flex-wrap">
          {(stats?.pending_orders ?? 0) > 0 && (
            <Link
              to={`/orders?status=active&time=all${scopeQuery}`}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold hover:bg-red-100 transition-colors"
            >
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" aria-hidden="true"></span>
              <span>{stats?.pending_orders} pesanan perlu diproses</span>
              <i className="fa-solid fa-arrow-right text-[10px]" aria-hidden="true"></i>
            </Link>
          )}

          {(stats?.order_types?.scheduled_today ?? 0) > 0 && (
            <Link
              to={`/orders?status=all&time=today&order_type=scheduled${scopeQuery}`}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-violet-50 border border-violet-200 text-violet-800 text-xs font-bold hover:bg-violet-100 transition-colors"
            >
              <i className="fa-solid fa-calendar-day text-violet-600" aria-hidden="true"></i>
              <span>{stats?.order_types.scheduled_today} pre-order dijadwalkan hari ini</span>
            </Link>
          )}

          {(stats?.unavailable_menu_count ?? 0) > 0 && (
            <button
              type="button"
              onClick={handleOpenUnavailableMenu}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold hover:bg-amber-100 transition-colors"
            >
              <i className="fa-solid fa-triangle-exclamation text-amber-600" aria-hidden="true"></i>
              <span>{stats?.unavailable_menu_count} menu sedang nonaktif / habis</span>
              <i className="fa-solid fa-arrow-right text-[10px]" aria-hidden="true"></i>
            </button>
          )}

          {!isNetworkView && activeBranch && !activeBranch.is_open_now && (
            <Link
              to="/settings"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-stone-200/80 border border-stone-300 text-stone-800 text-xs font-bold hover:bg-stone-200 transition-colors"
            >
              <i className="fa-solid fa-store-slash text-stone-600" aria-hidden="true"></i>
              <span>Outlet sedang tutup</span>
            </Link>
          )}
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Paid Orders */}
        <div className="bg-white rounded-3xl p-5 border border-stone-200/90 shadow-sm hover:shadow-md transition-colors">
          <div className="flex items-center justify-between mb-3 gap-2">
            <span className="text-[11px] text-stone-500 font-bold uppercase tracking-wider">
              Pesanan Lunas · {activePeriodMeta.short}
            </span>
            <div
              className="w-9 h-9 rounded-2xl bg-brand-50 border border-brand-100 text-brand-600 flex items-center justify-center shrink-0 shadow-inner"
              aria-hidden="true"
            >
              <i className="fa-solid fa-receipt text-sm"></i>
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-stone-900 font-mono tabular-nums">
            {loading ? '—' : stats?.total_orders ?? 0}
          </div>
          {!loading && (
            <>
              <DeltaBadge
                value={stats?.orders_delta_pct ?? null}
                label={stats?.comparison_label}
              />
              <div className="flex items-center gap-2 flex-wrap mt-2.5 text-[10px] text-stone-500">
                <span>{stats?.completed_orders ?? 0} selesai</span>
                {(stats?.unpaid_orders ?? 0) > 0 && (
                  <span className="text-amber-700 font-semibold">
                    · {stats?.unpaid_orders} belum bayar
                  </span>
                )}
                {(stats?.cancelled_orders ?? 0) > 0 && (
                  <span className="text-stone-500">· {stats?.cancelled_orders} batal</span>
                )}
                {(stats?.refunded_orders ?? 0) > 0 && (
                  <span className="text-purple-600">· {stats?.refunded_orders} refund</span>
                )}
              </div>
            </>
          )}
        </div>

        {/* 2. Gross Revenue + Net Sales breakdown */}
        <div className="bg-white rounded-3xl p-5 border border-stone-200/90 shadow-sm hover:shadow-md transition-colors">
          <div className="flex items-center justify-between mb-3 gap-2">
            <span className="text-[11px] text-stone-500 font-bold uppercase tracking-wider">
              Omzet (Gross) · {activePeriodMeta.short}
            </span>
            <div
              className="w-9 h-9 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 shadow-inner"
              aria-hidden="true"
            >
              <i className="fa-solid fa-coins text-sm"></i>
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-stone-900 break-all font-mono tabular-nums">
            {loading ? '—' : formatRupiah(stats?.total_revenue ?? 0)}
          </div>
          {!loading && (
            <>
              <DeltaBadge
                value={stats?.revenue_delta_pct ?? null}
                label={stats?.comparison_label}
              />
              <div className="mt-2.5 space-y-0.5 text-[10px] text-stone-500">
                <div className="flex items-center justify-between gap-2">
                  <span>Penjualan bersih</span>
                  <span className="font-mono font-bold text-stone-800">
                    {formatRupiah(stats?.net_sales ?? 0)}
                  </span>
                </div>
                {((stats?.delivery_fee_total ?? 0) > 0 ||
                  (stats?.service_fee_total ?? 0) > 0 ||
                  (stats?.discount_total ?? 0) > 0) && (
                  <div className="text-[10px] text-stone-500 truncate">
                    Ongkir {formatRupiah(stats?.delivery_fee_total ?? 0)}
                    {(stats?.service_fee_total ?? 0) > 0
                      ? ` · Layanan ${formatRupiah(stats?.service_fee_total ?? 0)}`
                      : ''}
                    {(stats?.discount_total ?? 0) > 0
                      ? ` · Diskon -${formatRupiah(stats?.discount_total ?? 0)}`
                      : ''}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* 3. Average Order Value */}
        <div className="bg-white rounded-3xl p-5 border border-stone-200/90 shadow-sm hover:shadow-md transition-colors">
          <div className="flex items-center justify-between mb-3 gap-2">
            <span className="text-[11px] text-stone-500 font-bold uppercase tracking-wider">
              Rata-Rata / Pesanan
            </span>
            <div
              className="w-9 h-9 rounded-2xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0 shadow-inner"
              aria-hidden="true"
            >
              <i className="fa-solid fa-chart-simple text-sm"></i>
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-stone-900 break-all font-mono tabular-nums">
            {loading ? '—' : formatRupiah(stats?.avg_order ?? 0)}
          </div>
          {!loading && (
            <>
              <DeltaBadge
                value={stats?.avg_order_delta_pct ?? null}
                label={stats?.comparison_label}
              />
              <div className="flex items-center justify-between gap-2 mt-2.5 text-[10px] text-stone-500">
                <span>Rata-rata bersih</span>
                <span className="font-mono font-bold text-stone-800">
                  {formatRupiah(stats?.avg_net_order ?? 0)}
                </span>
              </div>
            </>
          )}
        </div>

        {/* 4. Live Active Queue */}
        <div className="bg-white rounded-3xl p-5 border border-stone-200/90 shadow-sm hover:border-brand-300 hover:shadow-md transition-colors flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3 gap-2">
              <span className="text-[11px] text-stone-500 font-bold uppercase tracking-wider flex items-center gap-1.5">
                <span>Antrean Aktif</span>
                <span className="px-1.5 py-0.5 rounded bg-stone-100 text-[10px] font-bold text-stone-500">
                  LIVE
                </span>
              </span>
              <div
                className={`w-9 h-9 rounded-2xl ${
                  (stats?.pending_orders ?? 0) > 0
                    ? 'bg-red-50 border border-red-200 text-red-600 animate-pulse'
                    : 'bg-stone-50 border border-stone-200 text-stone-500'
                } flex items-center justify-center shrink-0 shadow-inner`}
                aria-hidden="true"
              >
                <i className="fa-solid fa-clock text-sm"></i>
              </div>
            </div>
            <Link
              to={`/orders?status=active&time=all${scopeQuery}`}
              className="inline-block text-2xl sm:text-3xl font-extrabold text-stone-900 hover:text-brand-700 font-mono tabular-nums transition-colors"
            >
              {loading ? '—' : stats?.pending_orders ?? 0}
            </Link>
            {!loading && (stats?.pending_orders ?? 0) > 0 && stats?.active_queue ? (
              <div className="flex items-center gap-1.5 flex-wrap mt-2">
                {[
                  { id: 'accepted', label: 'Menunggu', count: stats.active_queue.accepted, cls: 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100' },
                  { id: 'preparing', label: 'Disiapkan', count: stats.active_queue.preparing, cls: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100' },
                  { id: 'ready', label: 'Siap', count: stats.active_queue.ready, cls: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100' },
                  { id: 'on_the_way', label: 'Diantar', count: stats.active_queue.on_the_way, cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100' },
                ]
                  .filter((stage) => stage.count > 0)
                  .map((stage) => (
                    <Link
                      key={stage.id}
                      to={`/orders?status=${stage.id}&time=all${scopeQuery}`}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold transition-colors ${stage.cls}`}
                    >
                      <span>{stage.label}</span>
                      <span className="font-mono">{stage.count}</span>
                    </Link>
                  ))}
              </div>
            ) : (
              <p className="text-[10px] text-stone-500 mt-1.5">
                Lunas menunggu diproses, disiapkan, atau diantar
              </p>
            )}
          </div>
          <Link
            to={`/orders?status=active&time=all${scopeQuery}`}
            className="text-[11px] text-brand-600 hover:text-brand-700 font-bold mt-3 inline-flex items-center gap-1 group"
          >
            <span>Buka antrean aktif</span>
            <i className="fa-solid fa-arrow-right text-[9px] group-hover:translate-x-0.5 transition-transform" aria-hidden="true"></i>
          </Link>
        </div>
      </div>

      {/* Main Charts Row: Sales Trend (amCharts 5) + Order Type Donut (amCharts 5) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 bg-white rounded-3xl p-4 sm:p-6 border border-stone-200 shadow-sm">
          <div className="flex items-start justify-between mb-4 flex-wrap gap-3">
            <div>
              <h3 className="font-serif font-bold text-base text-stone-900">
                {stats?.granularity === 'daily' ? 'Tren Penjualan Harian' : 'Penjualan per Jam'}
              </h3>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Hanya menghitung pesanan lunas · {activePeriodMeta.label}
              </p>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-3 text-[10px] text-stone-500">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-brand-600" aria-hidden="true"></span>
                  Pesanan
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className={`w-2.5 h-0.5 ${
                      salesMetric === 'revenue' ? 'bg-emerald-600' : 'bg-sky-600'
                    }`}
                    aria-hidden="true"
                  ></span>
                  {salesMetric === 'revenue' ? 'Omzet' : 'Bersih'}
                </span>
              </div>

              <div className="flex gap-1 bg-stone-100 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setSalesMetric('revenue')}
                  aria-pressed={salesMetric === 'revenue'}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors ${
                    salesMetric === 'revenue'
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  Omzet
                </button>
                <button
                  type="button"
                  onClick={() => setSalesMetric('net_sales')}
                  aria-pressed={salesMetric === 'net_sales'}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors ${
                    salesMetric === 'net_sales'
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  Bersih
                </button>
              </div>
            </div>
          </div>

          <SalesTrendChart
            data={stats?.series ?? []}
            granularity={stats?.granularity ?? 'hourly'}
            metric={salesMetric}
            loading={loading}
          />
        </div>

        <div className="xl:col-span-5 bg-white rounded-3xl p-4 sm:p-6 border border-stone-200 shadow-sm">
          <div className="mb-4">
            <h3 className="font-serif font-bold text-base text-stone-900">Komposisi Tipe Pesanan</h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Distribusi Antar, Ambil di Outlet, dan Pre-Order · {activePeriodMeta.label}
            </p>
          </div>
          <OrderTypeDonutChart
            breakdown={stats?.order_types}
            loading={loading}
            onSelectPreOrder={handleSelectPreOrder}
          />
        </div>
      </div>

      {/* Owner-only Network Per-Outlet Comparison & Health */}
      {isNetworkView && stats?.branches && stats.branches.length > 0 && (
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-stone-200 shadow-sm space-y-5">
          <div className="flex items-start justify-between flex-wrap gap-3">
            <div>
              <h3 className="font-serif font-bold text-base text-stone-900">
                Performa &amp; Kesehatan per Outlet
              </h3>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Klik outlet mana saja untuk melihat detail harian, menu terlaris, dan traffic-nya
              </p>
            </div>
            <span className="text-[11px] font-mono text-stone-500">
              {stats.branches.filter((b) => b.is_open_now).length}/{stats.branches.length} outlet buka
            </span>
          </div>

          <BranchComparisonChart
            branches={stats.branches}
            metric={salesMetric}
            onSelectBranch={handleSelectBranchDrilldown}
          />

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-stone-200">
                <tr>
                  <th className="text-left py-2.5 pr-3 font-bold text-stone-500 uppercase tracking-wider">
                    Outlet
                  </th>
                  <th className="text-center py-2.5 px-2 font-bold text-stone-500 uppercase tracking-wider">
                    Antrean
                  </th>
                  <th className="text-right py-2.5 px-2 font-bold text-stone-500 uppercase tracking-wider">
                    Pesanan
                  </th>
                  <th className="text-right py-2.5 px-2 font-bold text-stone-500 uppercase tracking-wider">
                    Omzet
                  </th>
                  <th className="text-right py-2.5 px-2 font-bold text-stone-500 uppercase tracking-wider hidden md:table-cell">
                    Bersih
                  </th>
                  <th className="text-right py-2.5 px-2 font-bold text-stone-500 uppercase tracking-wider hidden lg:table-cell">
                    Rata-Rata
                  </th>
                  <th className="text-center py-2.5 px-2 font-bold text-stone-500 uppercase tracking-wider hidden sm:table-cell">
                    Menu Habis
                  </th>
                  <th className="text-right py-2.5 pl-2 font-bold text-stone-500 uppercase tracking-wider">
                    Kontribusi ({salesMetric === 'revenue' ? 'Omzet' : 'Bersih'})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {sortedBranches.map((b) => {
                  const metricTotal =
                    salesMetric === 'revenue' ? stats.total_revenue : stats.net_sales
                  const metricValue = salesMetric === 'revenue' ? b.revenue : b.net_sales
                  const share = metricTotal > 0 ? (metricValue / metricTotal) * 100 : 0
                  return (
                    <tr
                      key={b.branch_id}
                      onClick={() => handleSelectBranchDrilldown(b.branch_id)}
                      className="hover:bg-brand-50/40 cursor-pointer transition-colors"
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              b.is_open_now ? 'bg-emerald-500' : 'bg-red-400'
                            }`}
                            title={b.is_open_now ? 'Outlet Buka' : 'Outlet Tutup'}
                          ></span>
                          <div className="min-w-0">
                            <div className="font-bold text-stone-900 flex items-center gap-1.5">
                              <span>{b.branch_name}</span>
                              <i
                                className="fa-solid fa-chevron-right text-[9px] text-stone-500"
                                aria-hidden="true"
                              ></i>
                            </div>
                            <div className="text-[10px] text-stone-500">
                              {b.is_open_now ? 'Buka' : 'Tutup'}
                              {b.today_hours ? ` · ${b.today_hours}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center">
                        {b.pending_orders > 0 ? (
                          <button
                            type="button"
                            onClick={(e) => handleOpenBranchOrders(e, b.branch_id)}
                            title={`Buka antrean aktif ${b.branch_name}`}
                            className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 font-mono font-extrabold text-[11px] transition-colors"
                          >
                            {b.pending_orders}
                          </button>
                        ) : (
                          <span className="text-stone-300 font-mono">0</span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-right font-mono">
                        <div className="font-bold text-stone-800">{b.orders}</div>
                        {b.cancelled_orders > 0 && (
                          <div className="text-[10px] text-stone-500">{b.cancelled_orders} batal</div>
                        )}
                      </td>
                      <td
                        className={`py-3 px-2 text-right font-mono ${
                          salesMetric === 'revenue' ? 'font-bold text-stone-900' : 'text-stone-600'
                        }`}
                      >
                        {formatRupiah(b.revenue)}
                      </td>
                      <td
                        className={`py-3 px-2 text-right font-mono hidden md:table-cell ${
                          salesMetric === 'net_sales' ? 'font-bold text-stone-900' : 'text-stone-600'
                        }`}
                      >
                        {formatRupiah(b.net_sales)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-stone-600 hidden lg:table-cell">
                        {formatRupiah(b.avg_order)}
                      </td>
                      <td className="py-3 px-2 text-center hidden sm:table-cell">
                        {b.unavailable_menu_count > 0 ? (
                          <button
                            type="button"
                            onClick={(e) => handleOpenBranchUnavailableMenu(e, b.branch_id)}
                            title={`Lihat menu habis di ${b.branch_name}`}
                            className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 font-mono font-bold text-[10px] transition-colors"
                          >
                            {b.unavailable_menu_count}
                          </button>
                        ) : (
                          <span className="text-emerald-600 text-[10px] font-bold">Lengkap</span>
                        )}
                      </td>
                      <td className="py-3 pl-2 text-right">
                        <span className="inline-flex items-center gap-2 justify-end">
                          <span className="w-14 h-1.5 bg-stone-100 rounded-full overflow-hidden hidden sm:block">
                            <span
                              className="block h-full bg-brand-500 rounded-full"
                              style={{ width: `${Math.min(100, share)}%` }}
                            ></span>
                          </span>
                          <span className="font-mono text-stone-600 w-8 text-right">
                            {share.toFixed(0)}%
                          </span>
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Operational Insights Row: Top Selling Items + Recent Orders */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Top Menu Items */}
        <div className="xl:col-span-6 bg-white rounded-3xl p-4 sm:p-6 border border-stone-200 shadow-sm">
          <div className="flex items-center justify-between mb-4 gap-2">
            <div>
              <h3 className="font-serif font-bold text-base text-stone-900">Menu Terlaris</h3>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Berdasarkan jumlah porsi terjual · {activePeriodMeta.label}
              </p>
            </div>
            <Link
              to="/menu"
              className="text-[11px] font-bold text-brand-600 hover:text-brand-700 inline-flex items-center gap-1 shrink-0"
            >
              <span>Kelola menu</span>
              <i className="fa-solid fa-arrow-right text-[9px]" aria-hidden="true"></i>
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-10 bg-stone-100 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : (stats?.top_items?.length ?? 0) === 0 ? (
            <div className="h-44 flex flex-col items-center justify-center text-stone-500 text-xs rounded-2xl border border-dashed border-stone-200 bg-stone-50/50">
              <i className="fa-solid fa-utensils text-2xl mb-2 opacity-40" aria-hidden="true"></i>
              <span>Belum ada penjualan menu pada periode ini</span>
            </div>
          ) : (
            <div className="space-y-3">
              {stats?.top_items.map((item, idx) => {
                const barPct = Math.max(6, Math.round((item.quantity / topItemMaxQty) * 100))
                return (
                  <div key={item.item_name} className="space-y-1">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-lg text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? 'bg-amber-100 text-amber-800'
                              : idx === 1
                                ? 'bg-stone-200 text-stone-700'
                                : idx === 2
                                  ? 'bg-orange-100 text-orange-800'
                                  : 'bg-stone-100 text-stone-500'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-bold text-stone-800 truncate">{item.item_name}</span>
                      </div>
                      <div className="text-right shrink-0 flex items-center gap-2.5">
                        <span className="text-[11px] font-mono font-extrabold text-brand-700">
                          {item.quantity}x
                        </span>
                        <span className="text-[11px] font-mono text-stone-500 w-24 text-right">
                          {formatRupiah(item.revenue)}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-stone-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-brand-500/80 rounded-full transition-colors"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Recent Orders */}
        <div className="xl:col-span-6 bg-white rounded-3xl p-4 sm:p-6 border border-stone-200 shadow-sm">
          <div className="flex items-center justify-between mb-4 gap-2">
            <div>
              <h3 className="font-serif font-bold text-base text-stone-900">Pesanan Terbaru</h3>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Pesanan aktif ditampilkan di urutan teratas
              </p>
            </div>
            <Link
              to={`/orders?status=all&time=${activePeriodMeta.ordersTime}${scopeQuery}`}
              className="text-[11px] font-bold text-brand-600 hover:text-brand-700 inline-flex items-center gap-1 shrink-0"
            >
              <span>Semua pesanan</span>
              <i className="fa-solid fa-arrow-right text-[9px]" aria-hidden="true"></i>
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-12 bg-stone-100 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : (stats?.recent_orders?.length ?? 0) === 0 ? (
            <div className="h-44 flex flex-col items-center justify-center text-stone-500 text-xs rounded-2xl border border-dashed border-stone-200 bg-stone-50/50">
              <i className="fa-solid fa-receipt text-2xl mb-2 opacity-40" aria-hidden="true"></i>
              <span>Belum ada pesanan lunas tercatat</span>
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {stats?.recent_orders.map((ord) => {
                const sm = STATUS_META[ord.status] ?? {
                  label: ord.status,
                  cls: 'bg-stone-100 text-stone-600 border-stone-200',
                }
                return (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => handleOpenRecentOrder(ord.id, ord.branch_id)}
                    className="w-full text-left py-2.5 px-2 -mx-2 rounded-xl hover:bg-stone-50 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        {sm.active && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shrink-0"
                            aria-hidden="true"
                          ></span>
                        )}
                        <span className="text-xs font-extrabold text-stone-900 font-mono">
                          {ord.order_number}
                        </span>
                        <span className="text-xs font-semibold text-stone-700 truncate">
                          {ord.customer_name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-stone-500 flex-wrap">
                        {isNetworkView && (
                          <span className="font-semibold text-stone-600">{ord.branch_name} ·</span>
                        )}
                        <span>{orderTypeLabel(ord.order_type)}</span>
                        <span>·</span>
                        <span className="font-mono">{formatOrderDateTimeWIB(ord.created_at)}</span>
                        {ord.order_type === 'scheduled' && ord.scheduled_at && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200 font-semibold">
                            <i className="fa-solid fa-calendar-clock text-[9px]" aria-hidden="true"></i>
                            Jadwal: {formatOrderDateTimeWIB(ord.scheduled_at)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <div className="text-xs font-mono font-extrabold text-stone-900">
                        {formatRupiah(ord.grand_total)}
                      </div>
                      <span
                        className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${sm.cls}`}
                      >
                        {sm.label}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Traffic & QR Analytics (scoped to network or selected outlet) */}
      {canViewTraffic && (
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-stone-200 shadow-sm space-y-5">
          <div className="flex items-start justify-between flex-wrap gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-serif font-bold text-base text-stone-900">
                  Traffic &amp; Sumber QR ({trafficDays === 1 ? 'Hari Ini' : `${trafficDays} Hari`})
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-100 text-stone-600 border border-stone-200">
                  {!isNetworkView
                    ? `Outlet: ${traffic?.branch_name || activeBranch?.name || 'Aktif'}`
                    : 'Seluruh Jaringan'}
                </span>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                Pelacakan kunjungan web, scan QR, dan konversi pesanan lunas
              </p>
            </div>

            <div className="flex items-center gap-1 bg-stone-100 rounded-xl p-1">
              {TRAFFIC_DAYS_OPTIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setTrafficDays(d)}
                  aria-pressed={trafficDays === d}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                    trafficDays === d
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {d === 1 ? '1H' : `${d}H`}
                </button>
              ))}
            </div>
          </div>

          {trafficError && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-xs font-semibold flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-2">
                <i className="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
                {trafficError}
              </span>
              <button type="button" onClick={() => void loadTraffic()} className="underline shrink-0 font-bold">
                Coba lagi
              </button>
            </div>
          )}

          {!traffic ? (
            trafficLoading ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="h-20 bg-stone-100 rounded-2xl animate-pulse" />
                  ))}
                </div>
                <div className="h-60 bg-stone-100/80 rounded-2xl animate-pulse" />
              </div>
            ) : null
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-stone-200 bg-stone-50/70 px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Total Kunjungan
              </p>
              <p className="text-xl font-extrabold text-stone-900 font-mono tabular-nums mt-1">
                {traffic.total_visits}
              </p>
              <p className="text-[10px] text-stone-500 mt-0.5">
                {traffic.unique_visitors} pengunjung unik · {overallConversionPct.toFixed(1)}% order
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Scan QR</p>
              <p className="text-xl font-extrabold text-amber-900 font-mono mt-1">
                {traffic.qr_visits}
              </p>
              <p className="text-[10px] text-amber-600 mt-0.5">
                {traffic.qr_unique_visitors} pengunjung unik
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Pesanan dari QR
              </p>
              <p className="text-xl font-extrabold text-emerald-900 font-mono mt-1">
                {traffic.qr_orders}
              </p>
              <p className="text-[10px] text-emerald-600 mt-0.5">
                {qrConversionPct.toFixed(1)}% konversi QR
              </p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                Omzet dari QR
              </p>
              <p className="text-xl font-extrabold text-sky-900 font-mono mt-1">
                {formatRupiah(traffic.qr_revenue)}
              </p>
              <p className="text-[10px] text-sky-600 mt-0.5">
                Dari {traffic.total_orders} pesanan lunas
              </p>
            </div>
          </div>

          {/* Daily Traffic & Conversion Chart (amCharts 5) */}
          <div>
            <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
              <span className="text-xs font-bold text-stone-700">
                Tren Kunjungan &amp; Pesanan Harian
              </span>
              <div className="flex items-center gap-3 text-[10px] text-stone-500">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-stone-300" aria-hidden="true"></span>
                  Kunjungan
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" aria-hidden="true"></span>
                  Scan QR
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-emerald-600" aria-hidden="true"></span>
                  Pesanan Lunas
                </span>
              </div>
            </div>
            <TrafficTrendChart data={traffic.daily} loading={trafficLoading} />
          </div>

          {traffic.sources.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-stone-200">
                  <tr>
                    <th className="text-left py-2 font-bold text-stone-500 uppercase tracking-wider">
                      Sumber
                    </th>
                    <th className="text-left py-2 font-bold text-stone-500 uppercase tracking-wider">
                      Medium
                    </th>
                    <th className="text-right py-2 font-bold text-stone-500 uppercase tracking-wider">
                      Kunjungan
                    </th>
                    <th className="text-right py-2 font-bold text-stone-500 uppercase tracking-wider">
                      Unik
                    </th>
                    <th className="text-right py-2 font-bold text-stone-500 uppercase tracking-wider">
                      Pesanan
                    </th>
                    <th className="text-right py-2 font-bold text-stone-500 uppercase tracking-wider hidden sm:table-cell">
                      Konversi
                    </th>
                    <th className="text-right py-2 font-bold text-stone-500 uppercase tracking-wider">
                      Omzet
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {traffic.sources.map((s) => {
                    const conv =
                      s.unique_visitors > 0 ? (s.orders / s.unique_visitors) * 100 : null
                    return (
                      <tr key={`${s.source}-${s.medium}`} className="hover:bg-stone-50/50">
                        <td className="py-2 font-bold text-stone-900">{s.source}</td>
                        <td className="py-2 text-stone-500">{s.medium}</td>
                        <td className="py-2 text-right font-mono text-stone-700">{s.visits}</td>
                        <td className="py-2 text-right font-mono text-stone-500">
                          {s.unique_visitors}
                        </td>
                        <td className="py-2 text-right font-mono font-bold text-emerald-700">
                          {s.orders}
                        </td>
                        <td className="py-2 text-right font-mono text-stone-500 hidden sm:table-cell">
                          {conv !== null ? `${conv.toFixed(1)}%` : '—'}
                        </td>
                        <td className="py-2 text-right font-mono font-bold text-stone-900">
                          {formatRupiah(s.revenue)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
