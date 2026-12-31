import {
  ChangeDetectionStrategy,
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
import { SectionLocaleBannerComponent } from './section-locale-banner.component';

export type SectionAsyncStateMode = 'idle' | 'loading' | 'error' | 'locale-error';
export type SectionAsyncStateVariant = 'compact' | 'default' | 'tall';

@Component({
  selector: 'app-section-async-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SectionLocaleBannerComponent],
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
          <span class="deco-corner deco-corner-diamond deco-corner-diamond--tl" aria-hidden="true"></span>
          <span class="deco-corner deco-corner-diamond deco-corner-diamond--tr" aria-hidden="true"></span>
          <span class="deco-corner deco-corner-diamond deco-corner-diamond--bl" aria-hidden="true"></span>
          <span class="deco-corner deco-corner-diamond deco-corner-diamond--br" aria-hidden="true"></span>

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
          <span class="deco-corner deco-corner-diamond deco-corner-diamond--tl" aria-hidden="true"></span>
          <span class="deco-corner deco-corner-diamond deco-corner-diamond--tr" aria-hidden="true"></span>
          <span class="deco-corner deco-corner-diamond deco-corner-diamond--bl" aria-hidden="true"></span>
          <span class="deco-corner deco-corner-diamond deco-corner-diamond--br" aria-hidden="true"></span>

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
      <app-section-locale-banner [retrying]="retrying()" (retry)="onRetry()" />
    }
  `,
  styles: [
    `
      :host { display: block; --se: var(--surface-elevated); --ss: var(--surface-subtle); --ag: var(--accent-gold); }

      .async-state-wrap, .async-emblem { display: flex; align-items: center; justify-content: center; }
      .async-state-wrap { padding: 1rem 0 1.5rem; min-height: 19rem; }
      .async-state-wrap--compact { min-height: 15rem; }
      .async-state-wrap--tall { min-height: 23rem; }

      .async-deco-frame {
        position: relative; width: 100%; background: var(--se); border: 1px solid var(--border-control-gold);
        box-shadow: inset 0 0 0 4px var(--se), inset 0 0 0 5px color-mix(in srgb, var(--ag) 45%, transparent), 0 8px 24px #00000014;
      }

      .async-loading-frame, .async-loading-header, .async-loading-lines { display: flex; flex-direction: column; align-items: center; }
      .async-loading-frame, .async-error-card { padding: 2.25rem 2rem; }
      .async-loading-frame { max-width: 40rem; gap: 1.15rem; }
      .async-loading-header, .async-loading-lines { width: 100%; gap: 0.7rem; }

      .async-skeleton {
        display: block; height: 0.75rem; border-radius: 1px;
        background: linear-gradient(90deg, var(--ss), color-mix(in srgb, var(--ag) 24%, var(--ss)), var(--ss)) 0 0 / 220% 100%;
        animation: shimmer 1.8s ease-in-out infinite;
        animation-play-state: var(--ambient-play-state, running);
      }

      .async-skeleton--kicker { width: 24%; height: 0.55rem; }
      .async-skeleton--title { width: 56%; height: 1.05rem; }
      .async-skeleton--line { width: 88%; }
      .async-skeleton--line-mid { width: 74%; }
      .async-skeleton--line-short { width: 52%; }
      .async-loading-caption { margin: 0.25rem 0 0; font: italic 0.9rem var(--font-body); color: var(--ink-muted); text-align: center; }

      @keyframes shimmer { from { background-position: 100% 0; } to { background-position: -100% 0; } }

      .async-error-card { max-width: 27.5rem; text-align: center; }

      .async-emblem {
        width: 2.25rem; height: 2.25rem; margin: 0 auto 1.25rem;
        border: 1px solid var(--border-control-gold-strong);
        background: color-mix(in srgb, var(--ag) 12%, transparent);
        transform: rotate(45deg);
      }

      .async-emblem-mark { transform: rotate(-45deg); font: 700 1rem/1 var(--font-display); color: var(--ink-accent); }

      .async-error-title { margin: 0 0 0.75rem; font: 600 0.95rem/1.4 var(--font-display); letter-spacing: 0.16em; text-transform: uppercase; color: var(--ink-primary); }
      .async-error-description, .async-reload-link { color: var(--ink-secondary); }
      .async-error-description { margin: 0 auto 1.5rem; max-width: 22rem; font-size: 0.95rem; line-height: 1.65; }

      .async-retry-btn { min-height: 44px; padding: 0.75rem 1.75rem; font-size: 0.75rem; letter-spacing: 0.18em; &:disabled { opacity: 0.7; cursor: wait; } }
      .async-reload-row { margin-top: 0.9rem; }

      .async-reload-link {
        background: 0; border: 0; padding: 0.25rem 0.5rem; min-height: 36px; font: 0.85rem var(--font-body);
        text-decoration: underline; text-underline-offset: 4px; text-decoration-color: var(--border-control-gold);
        cursor: pointer; transition: color var(--transition-fast);
        &:is(:hover, :focus-visible) { color: var(--ink-primary); }
      }

      @media (prefers-reduced-motion: reduce) { .async-skeleton { animation: none; background: var(--ss); } }
      @media (max-width: 600px) { .async-loading-frame, .async-error-card { padding: 1.75rem 1.25rem; } }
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
