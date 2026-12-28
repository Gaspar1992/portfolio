import { expect, type Page } from '@playwright/test';

export type A11yViewMode = 'cinema' | 'standard';
export type A11yThemeMode = 'sepia' | 'noir';
export type A11yLocale = 'en' | 'es';

export interface ApplyA11yStateOptions {
  readonly locale?: A11yLocale;
}

export type A11yStateName =
  | 'cinema-sepia-desktop'
  | 'cinema-noir-desktop'
  | 'classic-sepia-desktop'
  | 'classic-noir-desktop'
  | 'mobile-cinema-sepia'
  | 'mobile-cinema-noir';

export interface A11yState {
  readonly name: A11yStateName;
  readonly mode: A11yViewMode;
  readonly theme: A11yThemeMode;
  readonly viewport: { readonly width: number; readonly height: number };
}

export const A11Y_STATES: readonly A11yState[] = [
  {
    name: 'cinema-sepia-desktop',
    mode: 'cinema',
    theme: 'sepia',
    viewport: { width: 1280, height: 800 },
  },
  {
    name: 'cinema-noir-desktop',
    mode: 'cinema',
    theme: 'noir',
    viewport: { width: 1280, height: 800 },
  },
  {
    name: 'classic-sepia-desktop',
    mode: 'standard',
    theme: 'sepia',
    viewport: { width: 1280, height: 800 },
  },
  {
    name: 'classic-noir-desktop',
    mode: 'standard',
    theme: 'noir',
    viewport: { width: 1280, height: 800 },
  },
  {
    name: 'mobile-cinema-sepia',
    mode: 'cinema',
    theme: 'sepia',
    viewport: { width: 393, height: 851 },
  },
  {
    name: 'mobile-cinema-noir',
    mode: 'cinema',
    theme: 'noir',
    viewport: { width: 393, height: 851 },
  },
] as const;

export const WCAG_22_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] as const;

export interface AxeViolationNodeDiagnostic {
  readonly ruleId: string;
  readonly impact: string;
  readonly wcagTags: readonly string[];
  readonly selector: string;
  readonly normalizedSelector: string;
  readonly failureSummary: string;
}

export interface ComputedContrastFailure {
  readonly selector: string;
  readonly normalizedSelector: string;
  readonly ratio: number;
  readonly requiredRatio: number;
  readonly foreground: string;
  readonly background: string;
  readonly text: string;
}

/**
 * Strips Angular view-encapsulation attributes so CSS selectors remain stable
 * across builds and readable in failure diagnostics.
 */
export function normalizeSelector(selector: string): string {
  return selector.replace(/\[_ngcontent-[^\]]+\]/g, '').replace(/\[_nghost-[^\]]+\]/g, '');
}

/**
 * Applies viewport, mode, and theme state to a Playwright page and waits for
 * the application shell to render in that exact state.
 */
export async function applyA11yState(
  page: Page,
  state: A11yState,
  options?: ApplyA11yStateOptions
): Promise<void> {
  await page.setViewportSize({
    width: state.viewport.width,
    height: state.viewport.height,
  });

  await page.addInitScript(
    ({ mode, theme, locale }) => {
      window.localStorage.setItem('portfolio_view_mode', mode);
      window.localStorage.setItem('portfolio_theme', theme);
      if (locale) {
        window.localStorage.setItem('portfolio_locale', locale);
      }
    },
    { mode: state.mode, theme: state.theme, locale: options?.locale }
  );

  await page.goto('/');
  await page.waitForSelector('app-hero');

  const container = page.locator('.film-container');
  await expect(container).toHaveAttribute('data-view-mode', state.mode);
  await expect(container).toHaveAttribute('data-theme', state.theme);
  if (options?.locale) {
    await expect(page.locator('html')).toHaveAttribute('lang', options.locale);
  }
}

/**
 * Evaluates computed foreground and effective ancestor-composited background
 * contrast for elements flagged as `incomplete` by axe-core `color-contrast`
 * (for example, elements underneath decorative pseudo-element overlays).
 */
export async function evaluateIncompleteContrast(
  page: Page,
  selectors: readonly string[]
): Promise<ComputedContrastFailure[]> {
  if (selectors.length === 0) {
    return [];
  }

  const rawFailures = await page.evaluate((targetSelectors) => {
    interface Rgba {
      r: number;
      g: number;
      b: number;
      a: number;
    }

    function parseRgba(color: string): Rgba | null {
      const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!match) return null;
      return {
        r: Number(match[1]),
        g: Number(match[2]),
        b: Number(match[3]),
        a: match[4] === undefined ? 1 : Number(match[4]),
      };
    }

    function composite(fg: Rgba, bg: Rgba): Rgba {
      const alpha = fg.a;
      return {
        r: Math.round(fg.r * alpha + bg.r * (1 - alpha)),
        g: Math.round(fg.g * alpha + bg.g * (1 - alpha)),
        b: Math.round(fg.b * alpha + bg.b * (1 - alpha)),
        a: 1,
      };
    }

    function relativeLuminance(color: Rgba): number {
      const toLinear = (channel: number) => {
        const normalized = channel / 255;
        return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * toLinear(color.r) + 0.7152 * toLinear(color.g) + 0.0722 * toLinear(color.b);
    }

    function contrastRatio(c1: Rgba, c2: Rgba): number {
      const l1 = relativeLuminance(c1);
      const l2 = relativeLuminance(c2);
      const lighter = Math.max(l1, l2);
      const darker = Math.min(l1, l2);
      return (lighter + 0.05) / (darker + 0.05);
    }

    function resolveEffectiveBackground(el: Element): Rgba {
      const layers: Rgba[] = [];
      let current: Element | null = el;
      while (current) {
        const parsed = parseRgba(window.getComputedStyle(current).backgroundColor);
        if (parsed && parsed.a > 0) {
          layers.unshift(parsed);
          if (parsed.a >= 1) break;
        }
        current = current.parentElement;
      }

      let resolved: Rgba = { r: 255, g: 255, b: 255, a: 1 };
      for (const layer of layers) {
        resolved = composite(layer, resolved);
      }
      return resolved;
    }

    const failures: Array<{
      selector: string;
      ratio: number;
      requiredRatio: number;
      foreground: string;
      background: string;
      text: string;
    }> = [];

    for (const selector of targetSelectors) {
      const el = document.querySelector(selector);
      if (!el) continue;
      // WCAG 2.2 SC 1.4.3 Incidental exception: pure decoration hidden from assistive tech.
      if (el.closest('[aria-hidden="true"]') !== null) continue;

      const style = window.getComputedStyle(el);
      const fgRaw = parseRgba(style.color);
      if (!fgRaw) continue;

      const bg = resolveEffectiveBackground(el);
      const fg = composite(fgRaw, bg);
      const ratio = contrastRatio(fg, bg);

      const fontSizePx = Number.parseFloat(style.fontSize);
      const fontWeight = Number.parseInt(style.fontWeight, 10) || 400;
      const isLargeText = fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
      const requiredRatio = isLargeText ? 3.0 : 4.5;

      if (ratio < requiredRatio) {
        failures.push({
          selector,
          ratio: Number(ratio.toFixed(2)),
          requiredRatio,
          foreground: `rgb(${fg.r}, ${fg.g}, ${fg.b})`,
          background: `rgb(${bg.r}, ${bg.g}, ${bg.b})`,
          text: (el.textContent ?? '').trim().slice(0, 40),
        });
      }
    }

    return failures;
  }, selectors);

  return rawFailures.map((failure) => ({
    ...failure,
    normalizedSelector: normalizeSelector(failure.selector),
  }));
}

export function formatAxeViolationDiagnostics(
  stateName: A11yStateName,
  violations: readonly AxeViolationNodeDiagnostic[]
): string {
  const lines = violations.map(
    (v) =>
      `  - [${v.ruleId}] (${v.impact}, ${v.wcagTags.join(', ')}) selector="${v.normalizedSelector}" :: ${v.failureSummary}`
  );
  return `WCAG 2.2 axe-core violations detected in state "${stateName}" (${violations.length}):\n${lines.join('\n')}`;
}

export function formatContrastFailureDiagnostics(
  stateName: A11yStateName,
  failures: readonly ComputedContrastFailure[]
): string {
  const lines = failures.map(
    (f) =>
      `  - [color-contrast / WCAG 2.2 SC 1.4.3] selector="${f.normalizedSelector}" ratio=${f.ratio}:1 (required >=${f.requiredRatio}:1, fg=${f.foreground}, bg=${f.background}, text="${f.text}")`
  );
  return `Computed WCAG 2.2 SC 1.4.3 color-contrast failures in state "${stateName}" (${failures.length}):\n${lines.join('\n')}`;
}
