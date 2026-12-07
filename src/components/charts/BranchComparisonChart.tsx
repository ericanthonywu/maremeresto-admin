import React, { useEffect, useMemo, useRef } from 'react'
import * as am5 from '@amcharts/amcharts5'
import * as am5xy from '@amcharts/amcharts5/xy'
import { createChartRoot } from './createChartRoot'
import { formatRupiah } from '../../api/client'
import type { BranchSalesPoint } from '../../types'

interface BranchComparisonChartProps {
  branches: BranchSalesPoint[]
  metric: 'revenue' | 'net_sales'
  onSelectBranch?: (branchId: string) => void
}

function formatCompactRupiah(v: number): string {
  if (v === 0) return 'Rp 0'
  if (v >= 1_000_000) {
    const jt = v / 1_000_000
    return `Rp ${jt >= 10 ? jt.toFixed(0) : jt.toFixed(1).replace('.', ',')} jt`
  }
  if (v >= 1_000) return `Rp ${Math.round(v / 1_000)} rb`
  return `Rp ${v}`
}

export const BranchComparisonChart: React.FC<BranchComparisonChartProps> = ({
  branches,
  metric,
  onSelectBranch,
}) => {
  const chartRef = useRef<HTMLDivElement>(null)
  const onSelectRef = useRef(onSelectBranch)
  onSelectRef.current = onSelectBranch

  const chartData = useMemo(
    () =>
      [...branches]
        .sort((a, b) => {
          const av = metric === 'revenue' ? a.revenue : a.net_sales
          const bv = metric === 'revenue' ? b.revenue : b.net_sales
          if (bv !== av) return bv - av
          return b.orders - a.orders
        })
        .map((b) => ({
          branch_id: b.branch_id,
          branch_name: b.branch_name,
          orders: b.orders,
          value: metric === 'revenue' ? b.revenue : b.net_sales,
          revenueFmt: formatRupiah(b.revenue),
          netSalesFmt: formatRupiah(b.net_sales),
          avgFmt: formatRupiah(b.avg_order),
          labelText: `${formatCompactRupiah(metric === 'revenue' ? b.revenue : b.net_sales)} · ${b.orders} order`,
        })),
    [branches, metric]
  )

  const hasAny = useMemo(() => chartData.some((d) => d.value > 0 || d.orders > 0), [chartData])

  useEffect(() => {
    if (!hasAny || !chartRef.current) return

    const { root, dispose } = createChartRoot(chartRef.current)

    const chart = root.container.children.push(
      am5xy.XYChart.new(root, {
        panX: false,
        panY: false,
        wheelX: 'none',
        wheelY: 'none',
        paddingLeft: 4,
        paddingRight: 20,
        paddingTop: 4,
        paddingBottom: 4,
      })
    )

    const yRenderer = am5xy.AxisRendererY.new(root, {
      inversed: true,
      minGridDistance: 24,
      cellStartLocation: 0.18,
      cellEndLocation: 0.82,
    })
    yRenderer.grid.template.set('visible', false)
    yRenderer.labels.template.setAll({
      fontSize: 12,
      fontWeight: '700',
      fontFamily: 'Nunito Sans, ui-sans-serif, system-ui, sans-serif',
      fill: am5.color(0x292524),
      paddingRight: 8,
    })

    const yAxis = chart.yAxes.push(
      am5xy.CategoryAxis.new(root, {
        categoryField: 'branch_name',
        renderer: yRenderer,
      })
    )
    yAxis.data.setAll(chartData)

    const xRenderer = am5xy.AxisRendererX.new(root, {
      strokeOpacity: 0,
    })
    xRenderer.grid.template.setAll({
      stroke: am5.color(0xf0ece6),
      strokeDasharray: [3, 3],
    })
    xRenderer.labels.template.set('visible', false)

    const xAxis = chart.xAxes.push(
      am5xy.ValueAxis.new(root, {
        min: 0,
        extraMax: 0.35,
        renderer: xRenderer,
      })
    )

    const barColor = metric === 'revenue' ? 0xc87028 : 0x0284c7
    const tooltip = am5.Tooltip.new(root, {
      getFillFromSprite: false,
      labelText: `[bold #ffffff fontSize:12px]{branch_name}[/]
[#f2d8b4]Pesanan:[/] [bold #ffffff]{orders}[/]
[#6ee7b7]Omzet:[/] [bold #ffffff]{revenueFmt}[/]
[#7dd3fc]Penjualan Bersih:[/] [bold #ffffff]{netSalesFmt}[/]
[#d6d3d1]Rata-rata:[/] [bold #ffffff]{avgFmt}[/]`,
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

    const series = chart.series.push(
      am5xy.ColumnSeries.new(root, {
        name: 'Outlet',
        xAxis,
        yAxis,
        valueXField: 'value',
        categoryYField: 'branch_name',
        fill: am5.color(barColor),
        stroke: am5.color(barColor),
        tooltip,
      })
    )

    series.columns.template.setAll({
      cornerRadiusTR: 8,
      cornerRadiusBR: 8,
      strokeOpacity: 0,
      fillOpacity: 0.88,
      height: am5.percent(66),
      maxHeight: 28,
      cursorOverStyle: onSelectRef.current ? 'pointer' : 'default',
    })
    series.columns.template.states.create('hover', {
      fillOpacity: 1,
    })
    series.columns.template.events.on('click', (ev) => {
      const ctx = ev.target.dataItem?.dataContext as { branch_id?: string } | undefined
      if (ctx?.branch_id && onSelectRef.current) {
        onSelectRef.current(ctx.branch_id)
      }
    })

    series.bullets.push(() =>
      am5.Bullet.new(root, {
        locationX: 1,
        locationY: 0.5,
        sprite: am5.Label.new(root, {
          text: '{labelText}',
          centerY: am5.percent(50),
          centerX: am5.percent(0),
          populateText: true,
          paddingLeft: 8,
          fontSize: 11,
          fontWeight: '700',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fill: am5.color(0x44403c),
        }),
      })
    )

    series.data.setAll(chartData)
    series.appear(450)
    chart.appear(450, 50)

    return dispose
  }, [chartData, metric, hasAny])

  if (!hasAny) return null

  const heightPx = Math.max(130, branches.length * 46 + 24)
  return (
    <div
      ref={chartRef}
      style={{ height: `${heightPx}px` }}
      className="w-full"
      aria-label="Perbandingan performa antar outlet"
    />
  )
}
