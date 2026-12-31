import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { LocaleService } from '@core';

@Component({
  selector: 'app-section-locale-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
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
        (click)="retry.emit()"
        data-testid="locale-switch-retry-btn"
      >
        {{
          retrying()
            ? copy().sectionState.retryingButton
            : copy().sectionState.localeSwitchRetryButton
        }}
      </button>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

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
        box-shadow:
          inset 0 0 0 3px var(--surface-elevated),
          inset 0 0 0 4px color-mix(in srgb, var(--accent-gold) 35%, transparent);
      }

      .async-locale-banner-content {
        display: flex;
        align-items: center;
        gap: 0.95rem;
        flex: 1 1 18rem;
        min-width: 0;
      }

      .async-emblem {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 1.75rem;
        height: 1.75rem;
        flex-shrink: 0;
        border: 1px solid var(--border-control-gold-strong);
        background: color-mix(in srgb, var(--accent-gold) 12%, transparent);
        transform: rotate(45deg);
      }

      .async-emblem-mark {
        transform: rotate(-45deg);
        font: 700 1rem/1 var(--font-display);
        color: var(--ink-accent);
      }

      .async-locale-banner-copy {
        min-width: 0;
      }

      .async-locale-banner-title {
        margin: 0 0 0.2rem;
        font: 600 0.8rem/1.35 var(--font-display);
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--ink-primary);
      }

      .async-locale-banner-desc {
        margin: 0;
        font-size: 0.86rem;
        line-height: 1.5;
        color: var(--ink-secondary);
      }

      .async-locale-retry-btn {
        min-height: 44px;
        padding: 0.55rem 1.25rem;
        font-size: 0.72rem;
        letter-spacing: 0.16em;
        flex-shrink: 0;
        &:disabled {
          opacity: 0.7;
          cursor: wait;
        }
      }

      @media (max-width: 600px) {
        .async-locale-banner {
          padding: 0.85rem 1rem;
        }
      }
    `,
  ],
})
export class SectionLocaleBannerComponent {
  readonly copy = inject(LocaleService).copy;
  readonly retrying = input(false);
  readonly retry = output<void>();
}
