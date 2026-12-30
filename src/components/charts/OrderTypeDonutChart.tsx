import React, { useEffect, useMemo, useRef } from 'react'
import * as am5 from '@amcharts/amcharts5'
import * as am5percent from '@amcharts/amcharts5/percent'
import { createChartRoot } from './createChartRoot'
import { formatRupiah } from '../../api/client'
import type { OrderTypeBreakdown } from '../../types'

interface OrderTypeDonutChartProps {
  breakdown?: OrderTypeBreakdown
  loading?: boolean
  onSelectPreOrder?: (when: 'today' | 'tomorrow' | 'upcoming') => void
}

const CHANNELS = [
  { key: 'delivery' as const, label: 'Antar (Delivery)', color: 0xc87028, dotClass: 'bg-brand-600' },
  { key: 'pickup' as const, label: 'Ambil di Outlet', color: 0x059669, dotClass: 'bg-emerald-600' },
  { key: 'scheduled' as const, label: 'Pre-Order', color: 0x7c3aed, dotClass: 'bg-violet-600' },
]

export const OrderTypeDonutChart: React.FC<OrderTypeDonutChartProps> = ({
  breakdown,
  loading,
  onSelectPreOrder,
}) => {
  const chartRef = useRef<HTMLDivElement>(null)

  const rows = useMemo(() => {
    if (!breakdown) return []
    return CHANNELS.map((ch) => ({
      ...ch,
      orders: breakdown[ch.key].orders,
      revenue: breakdown[ch.key].revenue,
      net_sales: breakdown[ch.key].net_sales,
      revenueFmt: formatRupiah(breakdown[ch.key].revenue),
    }))
  }, [breakdown])

  const totalOrders = useMemo(() => rows.reduce((sum, r) => sum + r.orders, 0), [rows])

  useEffect(() => {
    if (loading || totalOrders === 0 || !chartRef.current) return

    const { root, dispose } = createChartRoot(chartRef.current)

    const chart = root.container.children.push(
      am5percent.PieChart.new(root, {
        innerRadius: am5.percent(66),
        layout: root.verticalLayout,
      })
    )

    const series = chart.series.push(
      am5percent.PieSeries.new(root, {
        valueField: 'orders',
        categoryField: 'label',
        alignLabels: false,
      })
    )

    series.labels.template.set('forceHidden', true)
    series.ticks.template.set('forceHidden', true)

    series.slices.template.setAll({
      stroke: am5.color(0xffffff),
      strokeWidth: 2,
      cornerRadius: 6,
      tooltipText:
        "[bold #ffffff]{label}[/]\n" +
        "Pesanan: [bold #ffffff]{orders}[/] ({valuePercentTotal.formatNumber('#.0')}%)\n" +
        "Omzet: [bold #ffffff]{revenueFmt}[/]",
    })

    series.get('colors')?.set(
      'colors',
      rows.filter((r) => r.orders > 0).map((r) => am5.color(r.color))
    )

    const tooltip = am5.Tooltip.new(root, {
      getFillFromSprite: false,
    })
    const tooltipBg = tooltip.get('background')
    tooltipBg?.setAll({
      fill: am5.color(0x1c1917),
      fillOpacity: 0.96,
      stroke: am5.color(0x44403c),
    })
    if (tooltipBg instanceof am5.PointedRectangle) {
      tooltipBg.set('cornerRadius', 10)
    }
    series.set('tooltip', tooltip)

    series.data.setAll(rows.filter((r) => r.orders > 0))

    // Center summary label
    chart.seriesContainer.children.push(
      am5.Label.new(root, {
        text: `[bold #1c1917 fontSize:20px]${totalOrders}[/]
[#78716c fontSize:10px]PESANAN[/]`,
        textAlign: 'center',
        centerX: am5.percent(50),
        centerY: am5.percent(50),
      })
    )

    series.appear(450, 50)

    return dispose
  }, [rows, totalOrders, loading])

  if (loading) {
    return <div className="h-56 bg-stone-100/80 rounded-2xl animate-pulse" />
  }

  return (
    <div className="space-y-4">
      {totalOrders === 0 ? (
        <div className="h-44 flex flex-col items-center justify-center text-stone-500 text-xs rounded-2xl border border-dashed border-stone-200 bg-stone-50/50">
          <i className="fa-solid fa-chart-pie text-2xl mb-2 opacity-40" aria-hidden="true"></i>
          <span>Belum ada pesanan pada periode ini</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] items-center gap-4">
          <div ref={chartRef} className="h-40 w-full" aria-label="Komposisi tipe pesanan" />
          <div className="space-y-2.5">
            {rows.map((r) => {
              const share = totalOrders > 0 ? (r.orders / totalOrders) * 100 : 0
              return (
                <div key={r.key} className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${r.dotClass}`} aria-hidden="true"></span>
                    <span className="font-semibold text-stone-700 truncate">{r.label}</span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono tabular-nums font-bold text-stone-900">{r.orders}</span>
                    <span className="text-[10px] text-stone-500 font-mono tabular-nums ml-1">({share.toFixed(0)}%)</span>
                    <div className="text-[10px] text-stone-500 font-mono">{formatRupiah(r.revenue)}</div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {breakdown && (
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-stone-100">
          <button
            type="button"
            onClick={() => onSelectPreOrder?.('today')}
            disabled={!onSelectPreOrder}
            className="rounded-xl bg-violet-50/70 border border-violet-100 px-2.5 py-2 text-center transition-colors hover:bg-violet-100/80 hover:border-violet-200 disabled:hover:bg-violet-50/70 disabled:cursor-default"
          >
            <div className="text-[10px] font-bold text-violet-700 uppercase tracking-wide">PO Hari Ini</div>
            <div className="text-base font-extrabold font-mono text-violet-950 mt-0.5">
              {breakdown.scheduled_today}
            </div>
          </button>
          <button
            type="button"
            onClick={() => onSelectPreOrder?.('tomorrow')}
            disabled={!onSelectPreOrder}
            className="rounded-xl bg-indigo-50/70 border border-indigo-100 px-2.5 py-2 text-center transition-colors hover:bg-indigo-100/80 hover:border-indigo-200 disabled:hover:bg-indigo-50/70 disabled:cursor-default"
          >
            <div className="text-[10px] font-bold text-indigo-700 uppercase tracking-wide">PO Besok</div>
            <div className="text-base font-extrabold font-mono text-indigo-950 mt-0.5">
              {breakdown.scheduled_tomorrow}
            </div>
          </button>
          <button
            type="button"
            onClick={() => onSelectPreOrder?.('upcoming')}
            disabled={!onSelectPreOrder}
            className="rounded-xl bg-stone-50 border border-stone-200 px-2.5 py-2 text-center transition-colors hover:bg-stone-100 hover:border-stone-300 disabled:hover:bg-stone-50 disabled:cursor-default"
          >
            <div className="text-[10px] font-bold text-stone-600 uppercase tracking-wide">PO Aktif</div>
            <div className="text-base font-extrabold font-mono text-stone-900 mt-0.5">
              {breakdown.scheduled_upcoming}
            </div>
          </button>
        </div>
      )}
    </div>
  )
}
