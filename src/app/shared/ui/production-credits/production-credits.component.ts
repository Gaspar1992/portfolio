import { Component, ElementRef, effect, inject } from '@angular/core';
import { LocaleService, PrintLifecycleService, WebMcpInspectorService } from '@core';

const REDUCED_MOTION_MEDIA_QUERY = '(prefers-reduced-motion: reduce)';
const SCROLL_BOTTOM_CLEARANCE_PX = 16;
const SCROLL_TOP_CLEARANCE_PX = 12;

@Component({
  selector: 'app-production-credits',
  template: `
    <details
      class="production-credits"
      data-testid="production-credits"
      (toggle)="onToggle($event)"
    >
      <summary
        class="production-credits-summary"
        data-testid="production-credits-summary"
      >
        <span class="summary-spacer print-hidden" aria-hidden="true"></span>
        <span class="summary-title">
          <span aria-hidden="true">✦</span>
          <span>{{ copy().footer.productionCredits.toggleLabel }}</span>
        </span>
        <svg
          class="summary-chevron print-hidden"
          width="18"
          height="18"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 7.5L10 12.5L15 7.5" />
        </svg>
      </summary>

      <div
        class="production-credits-body"
        data-testid="production-credits-panel"
      >
        <dl class="credits-grid">
          <div class="credit-row" data-testid="production-credit-runtime">
            <dt class="credit-label">{{ copy().footer.productionCredits.runtimeLabel }}</dt>
            <dd class="credit-value">{{ copy().footer.productionCredits.runtimeValue }}</dd>
          </div>
          <div class="credit-row" data-testid="production-credit-theming">
            <dt class="credit-label">{{ copy().footer.productionCredits.themingLabel }}</dt>
            <dd class="credit-value">{{ copy().footer.productionCredits.themingValue }}</dd>
          </div>
          <div class="credit-row" data-testid="production-credit-quality">
            <dt class="credit-label">{{ copy().footer.productionCredits.qualityLabel }}</dt>
            <dd class="credit-value">{{ copy().footer.productionCredits.qualityValue }}</dd>
          </div>
          <div class="credit-row" data-testid="production-credit-agent">
            <dt class="credit-label">{{ copy().footer.productionCredits.agentLabel }}</dt>
            <dd class="credit-value">{{ copy().footer.productionCredits.agentValue }}</dd>
          </div>
        </dl>

        <div class="credits-links">
          <a
            class="credit-link"
            href="https://github.com/Gaspar1992/portfolio"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="production-credits-repo-link"
          >
            <span>{{ copy().footer.productionCredits.sourceLinkLabel }}</span>
            <span aria-hidden="true">↗</span>
            <span class="sr-only">{{ copy().footer.productionCredits.externalLinkSr }}</span>
          </a>
          <a
            class="credit-link"
            href="llms.txt"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="production-credits-llms-link"
          >
            <span>{{ copy().footer.productionCredits.llmsLinkLabel }}</span>
            <span aria-hidden="true">↗</span>
            <span class="sr-only">{{ copy().footer.productionCredits.externalLinkSr }}</span>
          </a>
          <button
            type="button"
            class="credit-link credit-link--btn print-hidden"
            aria-haspopup="dialog"
            [attr.aria-controls]="
              webMcpInspector.isOpen() && webMcpInspector.isDialogMounted()
                ? 'webmcp-inspector-dialog'
                : null
            "
            data-testid="production-credits-webmcp-btn"
            (click)="openWebMcpInspector($event)"
          >
            <span>{{ copy().footer.productionCredits.inspectWebMcpLabel }}</span>
          </button>
        </div>
      </div>
    </details>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        font-style: normal;
        text-align: start;
      }

      .production-credits {
        max-width: 720px;
        width: 100%;
        margin-inline: auto;
        background: var(--surface-elevated);
        border: 1px solid var(--border-control-gold);
        color: var(--ink-primary);
      }

      .production-credits-summary {
        list-style: none;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        min-height: 44px;
        padding: 0.75rem 1.25rem;
        scroll-margin-block: 6rem;
        cursor: pointer;
        background: var(--surface-elevated);
        color: var(--ink-accent);
        font-family: var(--font-display);
        font-size: 0.78rem;
        font-weight: 600;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        transition: background-color var(--transition-fast);

        &::-webkit-details-marker {
          display: none;
        }

        &:hover {
          background: var(--surface-subtle);
        }

        &:focus-visible {
          outline: var(--focus-ring-width) solid var(--focus-ring-color);
          outline-offset: var(--focus-ring-offset);
        }
      }

      .production-credits[open] > .production-credits-summary {
        border-block-end: 1px solid var(--surface-subtle);
      }

      .summary-spacer {
        width: 18px;
        flex-shrink: 0;
      }

      .summary-title {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        text-align: center;
      }

      .summary-chevron {
        flex-shrink: 0;
        color: var(--ink-accent);
        transition: transform var(--transition-fast);
      }

      .production-credits[open] .summary-chevron {
        transform: rotate(180deg);
      }

      .production-credits-body {
        padding: 1rem 1.5rem 1.25rem;
      }

      .credits-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        column-gap: 2rem;
        margin: 0;
      }

      .credit-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.75rem;
        padding-block: 0.75rem;
        border-block-end: 1px solid var(--surface-subtle);
      }

      .credit-row:nth-last-child(-n + 2) {
        border-block-end: 0;
      }

      .credit-label {
        flex-shrink: 0;
        font-family: var(--font-display);
        font-size: 0.7rem;
        font-weight: 600;
        letter-spacing: 0.15em;
        text-transform: uppercase;
        color: var(--ink-muted);
      }

      .credit-value {
        margin: 0;
        font-family: var(--font-body);
        font-size: 0.82rem;
        line-height: 1.45;
        color: var(--ink-primary);
        text-align: end;
      }

      .credits-links {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 0.25rem 2rem;
        margin-block-start: 0.35rem;
        padding-block-start: 0.65rem;
        border-block-start: 1px solid var(--surface-subtle);
      }

      .credit-link {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        min-height: 44px;
        padding-inline: 0.25rem;
        scroll-margin-block: 6rem;
        border-block-end: 0;
        font-family: var(--font-body);
        font-size: 0.84rem;
        color: var(--ink-accent);
        text-decoration: underline;
        text-underline-offset: 4px;
        transition: color var(--transition-fast);

        &:hover {
          color: var(--ink-primary);
        }

        &:focus-visible {
          outline: var(--focus-ring-width) solid var(--focus-ring-color);
          outline-offset: var(--focus-ring-offset);
        }
      }

      .credit-link--btn {
        appearance: none;
        border: 0;
        background: transparent;
        cursor: pointer;
      }

      @media (max-width: 640px) {
        .production-credits-body {
          padding: 0.75rem 1rem 1rem;
        }

        .credits-grid {
          grid-template-columns: 1fr;
        }

        .credit-row:nth-last-child(-n + 2) {
          border-block-end: 1px solid var(--surface-subtle);
        }

        .credit-row:last-child {
          border-block-end: 0;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .production-credits-summary,
        .summary-chevron,
        .credit-link {
          transition: none;
        }
      }

      @media print {
        .production-credits {
          background: #ffffff;
          color: #111111;
          border-color: #111111;
          break-inside: avoid;
        }

        .production-credits-summary,
        .credit-label,
        .credit-value,
        .credit-link {
          background: #ffffff;
          color: #111111;
        }

        .production-credits-summary {
          justify-content: center;
          cursor: default;
        }
      }
    `,
  ],
})
export class ProductionCreditsComponent {
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly printLifecycle = inject(PrintLifecycleService);
  private wasOpenBeforePrint: boolean | null = null;
  protected readonly webMcpInspector = inject(WebMcpInspectorService);
  readonly copy = inject(LocaleService).copy;

  constructor() {
    effect(() => {
      const details = this.elementRef.nativeElement.querySelector('details');
      if (!details) {
        return;
      }

      if (this.printLifecycle.isPrinting()) {
        this.wasOpenBeforePrint ??= details.open;
        details.open = true;
      } else if (this.wasOpenBeforePrint !== null) {
        details.open = this.wasOpenBeforePrint;
        this.wasOpenBeforePrint = null;
      }
    });
  }

  openWebMcpInspector(event: Event): void {
    const trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.webMcpInspector.open({
      initialTool: 'get_projects',
      trigger,
    });
  }

  onToggle(event: Event): void {
    const details = event.target as HTMLDetailsElement | null;
    if (!details?.open || this.printLifecycle.isPrinting() || typeof window === 'undefined') {
      return;
    }

    const viewport = this.elementRef.nativeElement.closest<HTMLElement>('.cinema-screen-viewport');
    if (!viewport || typeof viewport.scrollBy !== 'function') {
      return;
    }

    const viewportRect = viewport.getBoundingClientRect();
    const detailsRect = details.getBoundingClientRect();
    if (detailsRect.bottom <= viewportRect.bottom) {
      return;
    }

    let desiredScroll = detailsRect.bottom - viewportRect.bottom + SCROLL_BOTTOM_CLEARANCE_PX;

    const endSlide = this.elementRef.nativeElement.closest<HTMLElement>('.cinema-the-end-slide');
    const endTitle = endSlide?.querySelector<HTMLElement>('.the-end-title');
    if (endTitle) {
      const titleRect = endTitle.getBoundingClientRect();
      const maxScroll = Math.max(0, titleRect.top - viewportRect.top - SCROLL_TOP_CLEARANCE_PX);
      desiredScroll = Math.min(desiredScroll, maxScroll);
    }

    if (desiredScroll <= 0) {
      return;
    }

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia(REDUCED_MOTION_MEDIA_QUERY).matches;

    viewport.scrollBy({
      top: desiredScroll,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }
}
