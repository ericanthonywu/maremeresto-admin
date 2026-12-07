import * as am5 from '@amcharts/amcharts5'
import am5themes_Animated from '@amcharts/amcharts5/themes/Animated'

const CHART_FONT_FAMILY = "'Nunito Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"

/**
 * Creates an amCharts 5 Root configured for crisp HiDPI rendering on mobile
 * (especially iOS Safari, where amCharts defaults useSafeResolution=true and
 * downgrades canvas DPR to 1x, causing blurry charts).
 */
export function createChartRoot(element: HTMLElement): { root: am5.Root; dispose: () => void } {
  const root = am5.Root.new(element, { useSafeResolution: false })

  const typographyTheme = am5.Theme.new(root)
  typographyTheme.rule('Label').setAll({
    fontFamily: CHART_FONT_FAMILY,
  })

  root.setThemes([am5themes_Animated.new(root), typographyTheme])

  let disposed = false
  const safeResize = () => {
    if (disposed || root.isDisposed()) return
    root.resize()
  }

  // Re-measure canvas text once webfonts finish loading so labels never stay blurry/clipped.
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(safeResize)
  }

  // Re-sync canvas backing store on mobile orientation / visualViewport zoom changes.
  const onViewportChange = () => {
    window.requestAnimationFrame(safeResize)
  }
  window.addEventListener('orientationchange', onViewportChange)
  window.visualViewport?.addEventListener('resize', onViewportChange)

  const dispose = () => {
    disposed = true
    window.removeEventListener('orientationchange', onViewportChange)
    window.visualViewport?.removeEventListener('resize', onViewportChange)
    if (!root.isDisposed()) {
      root.dispose()
    }
  }

  return { root, dispose }
}
