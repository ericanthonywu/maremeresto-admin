import React, { useEffect, useMemo, useRef } from 'react'
import * as am5 from '@amcharts/amcharts5'
import * as am5xy from '@amcharts/amcharts5/xy'
import am5themes_Animated from '@amcharts/amcharts5/themes/Animated'
import type { TrafficDailyPoint } from '../../api/client'

interface TrafficTrendChartProps {
  data: TrafficDailyPoint[]
  loading?: boolean
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  const m = Number(parts[1]) - 1
  const d = Number(parts[2])
  if (!Number.isFinite(m) || m < 0 || m > 11 || !Number.isFinite(d)) return isoDate
  return `${String(d).padStart(2, '0')} ${MONTHS[m]}`
}

export const TrafficTrendChart: React.FC<TrafficTrendChartProps> = ({ data, loading }) => {
  const chartRef = useRef<HTMLDivElement>(null)

  const chartData = useMemo(
    () =>
      data.map((d) => ({
        ...d,
        label: formatShortDate(d.date),
      })),
    [data]
  )

  const hasAny = useMemo(
    () => data.some((d) => d.visits > 0 || d.qr_visits > 0 || d.orders > 0),
    [data]
  )

  useEffect(() => {
    if (loading || !hasAny || !chartRef.current) return

    const root = am5.Root.new(chartRef.current)
    root.setThemes([am5themes_Animated.new(root)])

    const chart = root.container.children.push(
      am5xy.XYChart.new(root, {
        panX: false,
        panY: false,
        wheelX: 'none',
        wheelY: 'none',
        paddingLeft: 0,
        paddingRight: 0,
        paddingTop: 10,
        paddingBottom: 4,
      })
    )

    const cursor = chart.set('cursor', am5xy.XYCursor.new(root, { behavior: 'none' }))
    cursor.lineY.set('visible', false)
    cursor.lineX.setAll({
      stroke: am5.color(0xa8a29e),
      strokeDasharray: [3, 3],
    })

    const xRenderer = am5xy.AxisRendererX.new(root, {
      minGridDistance: 46,
      cellStartLocation: 0.15,
      cellEndLocation: 0.85,
    })
    xRenderer.grid.template.set('visible', false)
    xRenderer.labels.template.setAll({
      fontSize: 10,
      fontFamily: 'Nunito Sans, ui-sans-serif, system-ui, sans-serif',
      fill: am5.color(0x78716c),
      paddingTop: 6,
    })

    const xAxis = chart.xAxes.push(
      am5xy.CategoryAxis.new(root, {
        categoryField: 'label',
        renderer: xRenderer,
      })
    )
    xAxis.data.setAll(chartData)

    // Left Y Axis — Visits & QR
    const visitsRenderer = am5xy.AxisRendererY.new(root, { strokeOpacity: 0 })
    visitsRenderer.grid.template.setAll({
      stroke: am5.color(0xf0ece6),
      strokeDasharray: [3, 3],
    })
    visitsRenderer.labels.template.setAll({
      fontSize: 10,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fill: am5.color(0x78716c),
    })
    const visitsAxis = chart.yAxes.push(
      am5xy.ValueAxis.new(root, {
        min: 0,
        extraMax: 0.18,
        maxPrecision: 0,
        renderer: visitsRenderer,
      })
    )

    // Right Y Axis — Paid Orders
    const ordersRenderer = am5xy.AxisRendererY.new(root, {
      opposite: true,
      strokeOpacity: 0,
    })
    ordersRenderer.grid.template.set('forceHidden', true)
    ordersRenderer.labels.template.setAll({
      fontSize: 10,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fill: am5.color(0x059669),
    })
    const ordersAxis = chart.yAxes.push(
      am5xy.ValueAxis.new(root, {
        min: 0,
        extraMax: 0.2,
        maxPrecision: 0,
        renderer: ordersRenderer,
      })
    )

    // Visits bars
    const visitsSeries = chart.series.push(
      am5xy.ColumnSeries.new(root, {
        name: 'Kunjungan',
        xAxis,
        yAxis: visitsAxis,
        valueYField: 'visits',
        categoryXField: 'label',
        fill: am5.color(0xd6d3d1),
        stroke: am5.color(0xd6d3d1),
      })
    )
    visitsSeries.columns.template.setAll({
      cornerRadiusTL: 4,
      cornerRadiusTR: 4,
      strokeOpacity: 0,
      fillOpacity: 0.85,
      maxWidth: 22,
    })
    visitsSeries.data.setAll(chartData)

    // QR Visits bars
    const qrSeries = chart.series.push(
      am5xy.ColumnSeries.new(root, {
        name: 'Scan QR',
        xAxis,
        yAxis: visitsAxis,
        valueYField: 'qr_visits',
        categoryXField: 'label',
        fill: am5.color(0xf59e0b),
        stroke: am5.color(0xf59e0b),
      })
    )
    qrSeries.columns.template.setAll({
      cornerRadiusTL: 4,
      cornerRadiusTR: 4,
      strokeOpacity: 0,
      fillOpacity: 0.9,
      maxWidth: 22,
    })
    qrSeries.data.setAll(chartData)

    // Orders line (carries combined tooltip)
    const tooltip = am5.Tooltip.new(root, {
      getFillFromSprite: false,
      pointerOrientation: 'horizontal',
      labelText: `[bold #ffffff fontSize:12px]{label}[/]
[#d6d3d1]Kunjungan:[/] [bold #ffffff]{visits}[/]
[#fcd34d]Scan QR:[/] [bold #ffffff]{qr_visits}[/]
[#6ee7b7]Pesanan Lunas:[/] [bold #ffffff]{orders}[/]`,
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

    const ordersSeries = chart.series.push(
      am5xy.SmoothedXLineSeries.new(root, {
        name: 'Pesanan Lunas',
        xAxis,
        yAxis: ordersAxis,
        valueYField: 'orders',
        categoryXField: 'label',
        stroke: am5.color(0x059669),
        fill: am5.color(0x059669),
        tooltip,
      })
    )
    ordersSeries.strokes.template.setAll({ strokeWidth: 2.5 })
    ordersSeries.bullets.push(() =>
      am5.Bullet.new(root, {
        sprite: am5.Circle.new(root, {
          radius: 3,
          fill: am5.color(0xffffff),
          stroke: am5.color(0x059669),
          strokeWidth: 2,
        }),
      })
    )
    ordersSeries.data.setAll(chartData)

    cursor.set('snapToSeries', [ordersSeries])

    visitsSeries.appear(400)
    qrSeries.appear(400)
    ordersSeries.appear(400)
    chart.appear(400, 50)

    return () => {
      root.dispose()
    }
  }, [chartData, hasAny, loading])

  if (loading) {
    return <div className="h-52 bg-stone-100/80 rounded-2xl animate-pulse" />
  }

  if (!hasAny) {
    return (
      <div className="h-40 flex flex-col items-center justify-center text-stone-400 text-xs rounded-2xl border border-dashed border-stone-200 bg-stone-50/50">
        <i className="fa-solid fa-signal text-xl mb-1.5 opacity-40" aria-hidden="true"></i>
        <span>Belum ada data kunjungan harian pada rentang ini</span>
      </div>
    )
  }

  return <div ref={chartRef} className="h-52 w-full" aria-label="Tren kunjungan dan konversi harian" />
}
