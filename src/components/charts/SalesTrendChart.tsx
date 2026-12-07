import React, { useEffect, useMemo, useRef } from 'react'
import * as am5 from '@amcharts/amcharts5'
import * as am5xy from '@amcharts/amcharts5/xy'
import am5themes_Animated from '@amcharts/amcharts5/themes/Animated'
import { formatRupiah } from '../../api/client'
import type { SalesSeriesPoint } from '../../types'

interface SalesTrendChartProps {
  data: SalesSeriesPoint[]
  granularity: 'hourly' | 'daily'
  metric: 'revenue' | 'net_sales'
  loading?: boolean
}

function formatCompactRupiah(v: number): string {
  if (v === 0) return '0'
  if (v >= 1_000_000) {
    const jt = v / 1_000_000
    return `${jt >= 10 ? jt.toFixed(0) : jt.toFixed(1).replace('.', ',')} jt`
  }
  if (v >= 1_000) return `${Math.round(v / 1_000)} rb`
  return String(v)
}

export const SalesTrendChart: React.FC<SalesTrendChartProps> = ({
  data,
  granularity,
  metric,
  loading,
}) => {
  const chartRef = useRef<HTMLDivElement>(null)

  const hasActivity = useMemo(
    () => data.some((d) => d.orders > 0 || d.revenue > 0 || d.net_sales > 0),
    [data]
  )

  const chartData = useMemo(
    () =>
      data.map((d) => ({
        ...d,
        revenueFmt: formatRupiah(d.revenue),
        netSalesFmt: formatRupiah(d.net_sales),
      })),
    [data]
  )

  useEffect(() => {
    if (loading || !hasActivity || !chartRef.current) return

    const root = am5.Root.new(chartRef.current)
    root.setThemes([am5themes_Animated.new(root)])
    root.interfaceColors.set('grid', am5.color(0xe7e5e4))
    root.interfaceColors.set('text', am5.color(0x57534e))

    const chart = root.container.children.push(
      am5xy.XYChart.new(root, {
        panX: false,
        panY: false,
        wheelX: 'none',
        wheelY: 'none',
        paddingLeft: 0,
        paddingRight: 0,
        paddingTop: 12,
        paddingBottom: 4,
        layout: root.verticalLayout,
      })
    )

    const cursor = chart.set(
      'cursor',
      am5xy.XYCursor.new(root, {
        behavior: 'none',
      })
    )
    cursor.lineY.set('visible', false)
    cursor.lineX.setAll({
      stroke: am5.color(0xa8a29e),
      strokeDasharray: [3, 3],
    })

    // X Axis
    const xRenderer = am5xy.AxisRendererX.new(root, {
      minGridDistance: granularity === 'hourly' ? 34 : 44,
      cellStartLocation: 0.18,
      cellEndLocation: 0.82,
    })
    xRenderer.grid.template.set('visible', false)
    xRenderer.labels.template.setAll({
      fontSize: 11,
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

    // Left Y Axis — Orders
    const ordersRenderer = am5xy.AxisRendererY.new(root, {
      strokeOpacity: 0,
    })
    ordersRenderer.grid.template.setAll({
      stroke: am5.color(0xf0ece6),
      strokeDasharray: [3, 3],
    })
    ordersRenderer.labels.template.setAll({
      fontSize: 11,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fill: am5.color(0x78716c),
    })

    const ordersAxis = chart.yAxes.push(
      am5xy.ValueAxis.new(root, {
        min: 0,
        extraMax: 0.18,
        maxPrecision: 0,
        renderer: ordersRenderer,
      })
    )

    // Right Y Axis — Currency
    const moneyRenderer = am5xy.AxisRendererY.new(root, {
      opposite: true,
      strokeOpacity: 0,
    })
    moneyRenderer.grid.template.set('forceHidden', true)
    moneyRenderer.labels.template.setAll({
      fontSize: 11,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fill: am5.color(0x78716c),
    })
    moneyRenderer.labels.template.adapters.add('text', (text, target) => {
      const dataItem = target.dataItem
      if (dataItem && typeof (dataItem as { get?: (k: string) => unknown }).get === 'function') {
        const val = (dataItem as { get: (k: string) => unknown }).get('value')
        if (typeof val === 'number') return formatCompactRupiah(val)
      }
      return text
    })

    const moneyAxis = chart.yAxes.push(
      am5xy.ValueAxis.new(root, {
        min: 0,
        extraMax: 0.18,
        renderer: moneyRenderer,
      })
    )

    // Series 1: Orders (Columns)
    const ordersSeries = chart.series.push(
      am5xy.ColumnSeries.new(root, {
        name: 'Pesanan',
        xAxis,
        yAxis: ordersAxis,
        valueYField: 'orders',
        categoryXField: 'label',
        fill: am5.color(0xc87028),
        stroke: am5.color(0xc87028),
      })
    )
    ordersSeries.columns.template.setAll({
      cornerRadiusTL: 6,
      cornerRadiusTR: 6,
      strokeOpacity: 0,
      fillOpacity: 0.85,
      width: am5.percent(62),
      maxWidth: 34,
    })
    ordersSeries.columns.template.states.create('hover', {
      fillOpacity: 1,
    })
    ordersSeries.data.setAll(chartData)

    // Series 2: Revenue / Net Sales (Smoothed Line + Soft Area)
    const lineHex = metric === 'revenue' ? 0x059669 : 0x0284c7
    const lineLabel = metric === 'revenue' ? 'Omzet (Gross)' : 'Penjualan Bersih'
    const tooltip = am5.Tooltip.new(root, {
      getFillFromSprite: false,
      pointerOrientation: 'horizontal',
      labelText: `[bold #ffffff fontSize: 12px]{label}[/]
[#f2d8b4]Pesanan:[/] [bold #ffffff]{orders}[/]
[#6ee7b7]Omzet:[/] [bold #ffffff]{revenueFmt}[/]
[#7dd3fc]Penjualan Bersih:[/] [bold #ffffff]{netSalesFmt}[/]`,
    })
    const tooltipBg = tooltip.get('background')
    tooltipBg?.setAll({
      fill: am5.color(0x1c1917),
      fillOpacity: 0.96,
      stroke: am5.color(0x44403c),
      strokeWidth: 1,
      shadowColor: am5.color(0x000000),
      shadowBlur: 12,
      shadowOpacity: 0.18,
    })
    if (tooltipBg instanceof am5.PointedRectangle) {
      tooltipBg.set('cornerRadius', 12)
    }

    const moneySeries = chart.series.push(
      am5xy.SmoothedXLineSeries.new(root, {
        name: lineLabel,
        xAxis,
        yAxis: moneyAxis,
        valueYField: metric,
        categoryXField: 'label',
        stroke: am5.color(lineHex),
        fill: am5.color(lineHex),
        tooltip,
      })
    )
    moneySeries.strokes.template.setAll({
      strokeWidth: 2.5,
    })
    moneySeries.fills.template.setAll({
      visible: true,
      fillOpacity: 0.12,
      fillGradient: am5.LinearGradient.new(root, {
        stops: [
          { color: am5.color(lineHex), opacity: 0.22 },
          { color: am5.color(lineHex), opacity: 0.0 },
        ],
      }),
    })
    moneySeries.bullets.push(() =>
      am5.Bullet.new(root, {
        sprite: am5.Circle.new(root, {
          radius: 3.5,
          fill: am5.color(0xffffff),
          stroke: am5.color(lineHex),
          strokeWidth: 2,
        }),
      })
    )
    moneySeries.data.setAll(chartData)

    cursor.set('snapToSeries', [moneySeries])

    ordersSeries.appear(450)
    moneySeries.appear(450)
    chart.appear(450, 50)

    return () => {
      root.dispose()
    }
  }, [chartData, granularity, metric, loading, hasActivity])

  if (loading) {
    return <div className="h-64 bg-stone-100/80 rounded-2xl animate-pulse" />
  }

  if (!hasActivity) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-stone-400 text-xs rounded-2xl border border-dashed border-stone-200 bg-stone-50/50">
        <i className="fa-solid fa-chart-column text-2xl mb-2 opacity-40" aria-hidden="true"></i>
        <p className="font-semibold text-stone-500">Belum ada transaksi lunas pada periode ini</p>
        <p className="text-[11px] text-stone-400 mt-0.5">Grafik akan muncul otomatis saat pesanan masuk</p>
      </div>
    )
  }

  return <div ref={chartRef} className="h-64 w-full" aria-label="Grafik tren penjualan" />
}
