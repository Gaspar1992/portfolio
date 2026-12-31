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
      const rgbMatch = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (rgbMatch) {
        return {
          r: Number(rgbMatch[1]),
          g: Number(rgbMatch[2]),
          b: Number(rgbMatch[3]),
          a: rgbMatch[4] === undefined ? 1 : Number(rgbMatch[4]),
        };
      }

      const srgbMatch = color.match(
        /color\(srgb\s+([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s+([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s+([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(?:\s*\/\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?%?))?\)/i
      );
      if (!srgbMatch) return null;

      const clampByte = (value: number) => Math.max(0, Math.min(255, Math.round(value * 255)));
      let alpha = 1;
      if (srgbMatch[4] !== undefined) {
        const rawAlpha = srgbMatch[4];
        alpha = rawAlpha.endsWith('%') ? Number.parseFloat(rawAlpha) / 100 : Number(rawAlpha);
        alpha = Math.max(0, Math.min(1, alpha));
      }

      return {
        r: clampByte(Number(srgbMatch[1])),
        g: clampByte(Number(srgbMatch[2])),
        b: clampByte(Number(srgbMatch[3])),
        a: alpha,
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

export interface InteractiveControlContrastFailure {
  readonly selector: string;
  readonly ratio: number;
  readonly borderRatio: number;
  readonly fillRatio: number;
  readonly borderColor: string;
  readonly fillColor: string;
  readonly parentBackground: string;
  readonly opacity: number;
  readonly text: string;
}

/**
 * Sweeps all visible, enabled interactive `button` and `a` controls on the page
 * for WCAG 2.2 SC 1.4.11 Non-text Contrast (3:1 minimum for rendered boundaries).
 * Skips controls whose visible border width is 0px (or transparent) AND whose
 * composited fill matches the adjacent parent background (e.g. borderless text
 * links or icon buttons that rely on text rather than boundaries).
 */
export async function evaluateInteractiveControlContrast(
  page: Page
): Promise<InteractiveControlContrastFailure[]> {
  return page.evaluate(async () => {
    const waitFrame = () =>
      new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => resolve());
      });
    await waitFrame();
    await waitFrame();

    const transitions = document
      .getAnimations()
      .filter((anim) => anim instanceof CSSTransition && anim.playState === 'running');
    if (transitions.length > 0) {
      await Promise.race([
        Promise.all(transitions.map((anim) => anim.finished.catch(() => undefined))),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1000)),
      ]);
    }

    interface Rgba {
      r: number;
      g: number;
      b: number;
      a: number;
    }

    function parseRgba(color: string): Rgba | null {
      const rgbMatch = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (rgbMatch) {
        return {
          r: Number(rgbMatch[1]),
          g: Number(rgbMatch[2]),
          b: Number(rgbMatch[3]),
          a: rgbMatch[4] === undefined ? 1 : Number(rgbMatch[4]),
        };
      }

      const srgbMatch = color.match(
        /color\(srgb\s+([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s+([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s+([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(?:\s*\/\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?%?))?\)/i
      );
      if (!srgbMatch) return null;

      const clampByte = (value: number) => Math.max(0, Math.min(255, Math.round(value * 255)));
      let alpha = 1;
      if (srgbMatch[4] !== undefined) {
        const rawAlpha = srgbMatch[4];
        alpha = rawAlpha.endsWith('%') ? Number.parseFloat(rawAlpha) / 100 : Number(rawAlpha);
        alpha = Math.max(0, Math.min(1, alpha));
      }

      return {
        r: clampByte(Number(srgbMatch[1])),
        g: clampByte(Number(srgbMatch[2])),
        b: clampByte(Number(srgbMatch[3])),
        a: alpha,
      };
    }

    function composite(fg: Rgba, bg: Rgba): Rgba {
      const alpha = Math.max(0, Math.min(1, fg.a));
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

    function resolveEffectiveBackground(startEl: Element | null): Rgba {
      const layers: Rgba[] = [];
      let current: Element | null = startEl;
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

    function resolveEffectiveOpacity(el: Element): number {
      let opacity = 1;
      let current: Element | null = el;
      while (current) {
        const style = window.getComputedStyle(current);
        if (style.display === 'none' || style.visibility === 'hidden') {
          return 0;
        }
        const localOpacity = Number.parseFloat(style.opacity);
        if (!Number.isNaN(localOpacity)) {
          opacity *= localOpacity;
        }
        if (opacity <= 0) return 0;
        current = current.parentElement;
      }
      return opacity;
    }

    function describeElement(el: Element): string {
      const tag = el.tagName.toLowerCase();
      const id = el.id ? `#${el.id}` : '';
      const testId = el.getAttribute('data-testid');
      const classes = Array.from(el.classList)
        .filter((cls) => !cls.startsWith('ng-'))
        .slice(0, 3)
        .map((cls) => `.${cls}`)
        .join('');
      return `${tag}${id}${classes}${testId ? `[data-testid="${testId}"]` : ''}`;
    }

    const failures: Array<{
      selector: string;
      ratio: number;
      borderRatio: number;
      fillRatio: number;
      borderColor: string;
      fillColor: string;
      parentBackground: string;
      opacity: number;
      text: string;
    }> = [];

    const controls = Array.from(document.querySelectorAll('button, a'));
    for (const el of controls) {
      if (el.closest('[aria-hidden="true"], [inert]') !== null) continue;
      if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;

      const effectiveOpacity = resolveEffectiveOpacity(el);
      if (effectiveOpacity <= 0) continue;

      const style = window.getComputedStyle(el);
      const parentBg = resolveEffectiveBackground(el.parentElement);

      // Evaluate composited fill against adjacent parent background
      const rawFill = parseRgba(style.backgroundColor);
      let hasVisibleFill = false;
      let fillRatio = 1;
      let fillColorStr = 'transparent';
      if (rawFill && rawFill.a > 0) {
        const effFill = composite({ ...rawFill, a: rawFill.a * effectiveOpacity }, parentBg);
        fillColorStr = `rgb(${effFill.r}, ${effFill.g}, ${effFill.b})`;
        if (effFill.r !== parentBg.r || effFill.g !== parentBg.g || effFill.b !== parentBg.b) {
          hasVisibleFill = true;
          fillRatio = contrastRatio(effFill, parentBg);
        }
      }

      // Evaluate visible borders across all four sides
      const sides: Array<{ width: string; style: string; color: string }> = [
        { width: style.borderTopWidth, style: style.borderTopStyle, color: style.borderTopColor },
        {
          width: style.borderRightWidth,
          style: style.borderRightStyle,
          color: style.borderRightColor,
        },
        {
          width: style.borderBottomWidth,
          style: style.borderBottomStyle,
          color: style.borderBottomColor,
        },
        {
          width: style.borderLeftWidth,
          style: style.borderLeftStyle,
          color: style.borderLeftColor,
        },
      ];

      let hasVisibleBorder = false;
      let bestBorderRatio = 0;
      let bestBorderColorStr = 'none';

      for (const side of sides) {
        const widthPx = Number.parseFloat(side.width);
        if (Number.isNaN(widthPx) || widthPx <= 0) continue;
        if (side.style === 'none' || side.style === 'hidden') continue;
        const parsedBorder = parseRgba(side.color);
        if (!parsedBorder || parsedBorder.a <= 0) continue;

        hasVisibleBorder = true;
        const effBorder = composite(
          { ...parsedBorder, a: parsedBorder.a * effectiveOpacity },
          parentBg
        );
        const ratio = contrastRatio(effBorder, parentBg);
        if (ratio > bestBorderRatio) {
          bestBorderRatio = ratio;
          bestBorderColorStr = `rgb(${effBorder.r}, ${effBorder.g}, ${effBorder.b})`;
        }
      }

      // If the control itself has no border, check whether its immediate parent
      // acts as a flush-fitting bordered frame (e.g. .disclosure-panel wrapping .disclosure-toggle).
      if (!hasVisibleBorder && el.parentElement) {
        const parentEl = el.parentElement;
        const parentRect = parentEl.getBoundingClientRect();
        if (Math.abs(parentRect.width - rect.width) <= 4) {
          const parentStyle = window.getComputedStyle(parentEl);
          const grandParentBg = resolveEffectiveBackground(parentEl.parentElement);
          const parentSides = [
            {
              width: parentStyle.borderTopWidth,
              style: parentStyle.borderTopStyle,
              color: parentStyle.borderTopColor,
            },
            {
              width: parentStyle.borderRightWidth,
              style: parentStyle.borderRightStyle,
              color: parentStyle.borderRightColor,
            },
            {
              width: parentStyle.borderBottomWidth,
              style: parentStyle.borderBottomStyle,
              color: parentStyle.borderBottomColor,
            },
            {
              width: parentStyle.borderLeftWidth,
              style: parentStyle.borderLeftStyle,
              color: parentStyle.borderLeftColor,
            },
          ];
          for (const side of parentSides) {
            const widthPx = Number.parseFloat(side.width);
            if (Number.isNaN(widthPx) || widthPx <= 0) continue;
            if (side.style === 'none' || side.style === 'hidden') continue;
            const parsedBorder = parseRgba(side.color);
            if (!parsedBorder || parsedBorder.a <= 0) continue;

            hasVisibleBorder = true;
            const effBorder = composite(
              { ...parsedBorder, a: parsedBorder.a * effectiveOpacity },
              grandParentBg
            );
            const ratio = contrastRatio(effBorder, grandParentBg);
            if (ratio > bestBorderRatio) {
              bestBorderRatio = ratio;
              bestBorderColorStr = `rgb(${effBorder.r}, ${effBorder.g}, ${effBorder.b})`;
            }
          }
        }
      }

      // Skip borderless text links / icon buttons that have no rendered boundary
      if (!hasVisibleBorder && !hasVisibleFill) continue;

      const effectiveBoundaryRatio = Math.max(
        hasVisibleBorder ? bestBorderRatio : 0,
        hasVisibleFill ? fillRatio : 0
      );

      if (effectiveBoundaryRatio < 3.0) {
        failures.push({
          selector: describeElement(el),
          ratio: Number(effectiveBoundaryRatio.toFixed(2)),
          borderRatio: Number(bestBorderRatio.toFixed(2)),
          fillRatio: Number(fillRatio.toFixed(2)),
          borderColor: bestBorderColorStr,
          fillColor: fillColorStr,
          parentBackground: `rgb(${parentBg.r}, ${parentBg.g}, ${parentBg.b})`,
          opacity: Number(effectiveOpacity.toFixed(2)),
          text: (el.textContent ?? el.getAttribute('aria-label') ?? '').trim().slice(0, 40),
        });
      }
    }

    return failures;
  });
}

export function formatInteractiveContrastFailureDiagnostics(
  contextLabel: string,
  failures: readonly InteractiveControlContrastFailure[]
): string {
  const lines = failures.map(
    (f) =>
      `  - [non-text-contrast / WCAG 2.2 SC 1.4.11] ${f.selector} ratio=${f.ratio}:1 (border=${f.borderRatio}:1 ${f.borderColor}, fill=${f.fillRatio}:1 ${f.fillColor}, parentBg=${f.parentBackground}, opacity=${f.opacity}, text="${f.text}")`
  );
  return `WCAG 2.2 SC 1.4.11 interactive control contrast failures in "${contextLabel}" (${failures.length}):\n${lines.join('\n')}`;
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
