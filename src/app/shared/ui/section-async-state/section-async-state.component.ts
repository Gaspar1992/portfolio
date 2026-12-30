import {
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { LocaleService } from '@core';

export type SectionAsyncStateMode = 'idle' | 'loading' | 'error' | 'locale-error';
export type SectionAsyncStateVariant = 'compact' | 'default' | 'tall';

@Component({
  selector: 'app-section-async-state',
  template: `
    <div
      class="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="section-status-region"
    >{{ statusMessage() }}</div>

    @if (mode() === 'loading') {
      <div
        class="async-state-wrap async-state-wrap--loading"
        [class.async-state-wrap--compact]="variant() === 'compact'"
        [class.async-state-wrap--tall]="variant() === 'tall'"
        data-testid="section-loading-state"
      >
        <div class="async-deco-frame async-loading-frame">
          <span class="deco-corner deco-corner--tl" aria-hidden="true"></span>
          <span class="deco-corner deco-corner--tr" aria-hidden="true"></span>
          <span class="deco-corner deco-corner--bl" aria-hidden="true"></span>
          <span class="deco-corner deco-corner--br" aria-hidden="true"></span>

          <div class="async-loading-header" aria-hidden="true">
            <span class="async-skeleton async-skeleton--kicker"></span>
            <span class="async-skeleton async-skeleton--title"></span>
          </div>

          <div class="async-loading-lines" aria-hidden="true">
            <span class="async-skeleton async-skeleton--line"></span>
            <span class="async-skeleton async-skeleton--line async-skeleton--line-mid"></span>
            <span class="async-skeleton async-skeleton--line async-skeleton--line-short"></span>
          </div>

          <p class="async-loading-caption">{{ copy().sectionState.loadingSubtitle }}</p>
        </div>
      </div>
    } @else if (mode() === 'error') {
      <div
        class="async-state-wrap async-state-wrap--error"
        [class.async-state-wrap--compact]="variant() === 'compact'"
        [class.async-state-wrap--tall]="variant() === 'tall'"
      >
        <div
          class="async-deco-frame async-error-card"
          role="alert"
          data-testid="section-error-card"
        >
          <span class="deco-corner deco-corner--tl" aria-hidden="true"></span>
          <span class="deco-corner deco-corner--tr" aria-hidden="true"></span>
          <span class="deco-corner deco-corner--bl" aria-hidden="true"></span>
          <span class="deco-corner deco-corner--br" aria-hidden="true"></span>

          <div class="async-emblem" aria-hidden="true">
            <span class="async-emblem-mark">!</span>
          </div>

          <h3 class="async-error-title" data-testid="section-error-title">
            {{ copy().sectionState.errorTitlePrefix }}{{ sectionTitle() }}
          </h3>

          <p class="async-error-description">
            {{ copy().sectionState.errorDescription }}
          </p>

          <button
            type="button"
            class="btn-deco btn-gold async-retry-btn"
            [disabled]="retrying()"
            (click)="onRetry()"
            data-testid="section-retry-btn"
          >
            {{ retrying() ? copy().sectionState.retryingButton : copy().sectionState.retryButton }}
          </button>

          <div class="async-reload-row">
            <button
              type="button"
              class="async-reload-link"
              (click)="reloadPage()"
              data-testid="section-reload-btn"
            >
              {{ copy().sectionState.reloadPage }}
            </button>
          </div>
        </div>
      </div>
    } @else if (mode() === 'locale-error') {
      <div
        class="async-locale-banner"
        role="alert"
        data-testid="locale-switch-error-banner"
      >
        <div class="async-locale-banner-content">
          <div class="async-emblem async-emblem--sm" aria-hidden="true">
            <span class="async-emblem-mark">!</span>
          </div>
          <div class="async-locale-banner-copy">
            <p class="async-locale-banner-title">{{ copy().sectionState.localeSwitchBannerTitle }}</p>
            <p class="async-locale-banner-desc">{{ copy().sectionState.localeSwitchBannerDescription }}</p>
          </div>
        </div>
        <button
          type="button"
          class="btn-deco btn-gold async-locale-retry-btn"
          [disabled]="retrying()"
          (click)="onRetry()"
          data-testid="locale-switch-retry-btn"
        >
          {{
            retrying()
              ? copy().sectionState.retryingButton
              : copy().sectionState.localeSwitchRetryButton
          }}
        </button>
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .async-state-wrap {
        display: flex;
        align-items: center;
        justify-content: center;
        padding-block: 1rem 1.5rem;
        min-height: 19rem;
      }

      .async-state-wrap--compact {
        min-height: 15rem;
      }

      .async-state-wrap--tall {
        min-height: 23rem;
      }

      .async-deco-frame {
        position: relative;
        width: 100%;
        background: var(--surface-elevated);
        border: 1px solid var(--border-control-gold);
        box-shadow:
          inset 0 0 0 4px var(--surface-elevated),
          inset 0 0 0 5px color-mix(in srgb, var(--accent-gold) 45%, transparent),
          0 8px 24px rgba(0, 0, 0, 0.08);
      }

      .deco-corner {
        position: absolute;
        width: 8px;
        height: 8px;
        background: var(--accent-gold);
        transform: rotate(45deg);
        pointer-events: none;
      }

      .deco-corner--tl {
        top: -4px;
        left: -4px;
      }

      .deco-corner--tr {
        top: -4px;
        right: -4px;
      }

      .deco-corner--bl {
        bottom: -4px;
        left: -4px;
      }

      .deco-corner--br {
        bottom: -4px;
        right: -4px;
      }

      /* Loading placeholder */
      .async-loading-frame {
        max-width: 40rem;
        padding: 2.25rem 2rem;
        display: flex;
        flex-direction: column;
        gap: 1.15rem;
        align-items: center;
      }

      .async-loading-header,
      .async-loading-lines {
        width: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.7rem;
      }

      .async-skeleton {
        display: block;
        height: 0.75rem;
        border-radius: 1px;
        background: linear-gradient(
          90deg,
          var(--surface-subtle) 0%,
          color-mix(in srgb, var(--accent-gold) 24%, var(--surface-subtle)) 50%,
          var(--surface-subtle) 100%
        );
        background-size: 220% 100%;
        animation: async-deco-shimmer 1.8s ease-in-out infinite;
      }

      .async-skeleton--kicker {
        width: 24%;
        height: 0.55rem;
      }

      .async-skeleton--title {
        width: 56%;
        height: 1.05rem;
      }

      .async-skeleton--line {
        width: 88%;
      }

      .async-skeleton--line-mid {
        width: 74%;
      }

      .async-skeleton--line-short {
        width: 52%;
      }

      .async-loading-caption {
        margin: 0.25rem 0 0;
        font-family: var(--font-body);
        font-size: 0.9rem;
        font-style: italic;
        color: var(--ink-muted);
        text-align: center;
      }

      @keyframes async-deco-shimmer {
        0% {
          background-position: 100% 0;
        }
        100% {
          background-position: -100% 0;
        }
      }

      /* Error recovery card */
      .async-error-card {
        max-width: 27.5rem;
        padding: 2.25rem 2rem;
        text-align: center;
      }

      .async-emblem {
        width: 2.25rem;
        height: 2.25rem;
        margin: 0 auto 1.25rem;
        border: 1px solid var(--border-control-gold-strong);
        background: color-mix(in srgb, var(--accent-gold) 12%, transparent);
        transform: rotate(45deg);
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .async-emblem--sm {
        width: 1.75rem;
        height: 1.75rem;
        margin: 0;
        flex-shrink: 0;
      }

      .async-emblem-mark {
        transform: rotate(-45deg);
        font-family: var(--font-display);
        font-size: 1rem;
        font-weight: 700;
        line-height: 1;
        color: var(--ink-accent);
      }

      .async-error-title {
        margin: 0 0 0.75rem;
        font-family: var(--font-display);
        font-size: 0.95rem;
        font-weight: 600;
        letter-spacing: 0.16em;
        line-height: 1.4;
        text-transform: uppercase;
        color: var(--ink-primary);
      }

      .async-error-description {
        margin: 0 auto 1.5rem;
        max-width: 22rem;
        font-family: var(--font-body);
        font-size: 0.95rem;
        line-height: 1.65;
        color: var(--ink-secondary);
      }

      .async-retry-btn {
        padding: 0.75rem 1.75rem;
        font-size: 0.75rem;
        letter-spacing: 0.18em;
        min-height: 44px;
      }

      .async-retry-btn:disabled,
      .async-locale-retry-btn:disabled {
        opacity: 0.7;
        cursor: wait;
      }

      .async-reload-row {
        margin-top: 0.9rem;
      }

      .async-reload-link {
        background: transparent;
        border: none;
        padding: 0.25rem 0.5rem;
        min-height: 36px;
        font-family: var(--font-body);
        font-size: 0.85rem;
        color: var(--ink-secondary);
        text-decoration: underline;
        text-underline-offset: 4px;
        text-decoration-color: var(--border-control-gold);
        cursor: pointer;
        transition: color var(--transition-fast);
      }

      .async-reload-link:hover,
      .async-reload-link:focus-visible {
        color: var(--ink-primary);
      }

      /* Inline locale-switch failure banner */
      .async-locale-banner {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.85rem 1.25rem;
        margin: 0 auto 1.5rem;
        max-width: 56rem;
        padding: 0.9rem 1.25rem;
        background: var(--surface-elevated);
        border: 1px solid var(--border-control-gold);
        box-shadow: inset 0 0 0 3px var(--surface-elevated),
          inset 0 0 0 4px color-mix(in srgb, var(--accent-gold) 35%, transparent);
      }

      .async-locale-banner-content {
        display: flex;
        align-items: center;
        gap: 0.95rem;
        flex: 1 1 18rem;
        min-width: 0;
      }

      .async-locale-banner-copy {
        min-width: 0;
      }

      .async-locale-banner-title {
        margin: 0 0 0.2rem;
        font-family: var(--font-display);
        font-size: 0.8rem;
        font-weight: 600;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--ink-primary);
        line-height: 1.35;
      }

      .async-locale-banner-desc {
        margin: 0;
        font-family: var(--font-body);
        font-size: 0.86rem;
        line-height: 1.5;
        color: var(--ink-secondary);
      }

      .async-locale-retry-btn {
        padding: 0.55rem 1.25rem;
        font-size: 0.72rem;
        letter-spacing: 0.16em;
        min-height: 44px;
        flex-shrink: 0;
      }

      :host-context([data-effects-paused="true"]) .async-skeleton {
        animation: none;
        background: var(--surface-subtle);
      }

      @media (prefers-reduced-motion: reduce) {
        .async-skeleton {
          animation: none;
          background: var(--surface-subtle);
        }
      }

      @media (max-width: 600px) {
        .async-loading-frame,
        .async-error-card {
          padding: 1.75rem 1.25rem;
        }

        .async-locale-banner {
          padding: 0.85rem 1rem;
        }
      }
    `,
  ],
})
export class SectionAsyncStateComponent {
  private readonly document = inject(DOCUMENT);
  readonly copy = inject(LocaleService).copy;

  readonly mode = input.required<SectionAsyncStateMode>();
  readonly sectionTitle = input.required<string>();
  readonly retrying = input(false);
  readonly variant = input<SectionAsyncStateVariant>('default');
  readonly focusTargetId = input<string | null>(null);

  readonly retry = output<void>();

  private readonly localeRetryInFlight = signal(false);

  readonly statusMessage = computed(() => {
    if (this.mode() === 'loading') {
      return `${this.copy().sectionState.loadingAnnouncementPrefix}${this.sectionTitle()}`;
    }
    if (this.mode() === 'idle' && this.localeRetryInFlight() && this.retrying()) {
      return `${this.copy().sectionState.loadingAnnouncementPrefix}${this.sectionTitle()}`;
    }
    return '';
  });

  constructor() {
    effect(() => {
      if (!this.retrying()) {
        this.localeRetryInFlight.set(false);
      }
    });
  }

  onRetry(): void {
    this.focusTarget();
    if (this.mode() === 'locale-error') {
      this.localeRetryInFlight.set(true);
    }
    this.retry.emit();
  }

  private focusTarget(): void {
    const targetId = this.focusTargetId()?.trim();
    if (!targetId) {
      return;
    }
    const target = this.document.getElementById(targetId);
    if (!target) {
      return;
    }
    if (!target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
    }
    if (typeof target.focus === 'function') {
      target.focus({ preventScroll: true });
    }
  }

  reloadPage(): void {
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  }
}
