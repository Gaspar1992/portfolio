import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { LocaleService } from '@core';

@Component({
  selector: 'app-section-loading-fallback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styles: `
    app-section-loading-fallback {
      display: contents;
    }
    @media screen {
      .section-loading {
        min-height: var(--section-deferred-min-height, max(95vh, 72rem));
      }
    }
    .section-loading {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 2rem 1.25rem;
    }
    .section-loading-card {
      --se: var(--surface-elevated);
      max-width: 36rem;
      width: 100%;
      padding: 2.25rem 1.75rem;
      text-align: center;
      background: var(--se);
      border: 1px solid var(--border-control-gold);
      box-shadow:
        inset 0 0 0 4px var(--se),
        inset 0 0 0 5px color-mix(in srgb, var(--accent-gold) 45%, transparent);
    }
    .section-loading-kicker {
      display: inline-block;
      margin-block-end: 1.15rem;
      font: 600 0.8rem / 1.2 var(--font-display);
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: var(--ink-accent);
    }
    .section-loading-bars {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.65rem;
      margin-block-end: 1.1rem;
    }
    .section-loading-bar {
      display: block;
      height: 0.7rem;
      border-radius: 1px;
      background: linear-gradient(
          90deg,
          var(--surface-subtle),
          color-mix(in srgb, var(--accent-gold) 24%, var(--surface-subtle)),
          var(--surface-subtle)
        )
        0 0 / 220% 100%;
      animation: app-loading-shimmer 1.8s ease-in-out infinite;
    }
    .section-loading-bar--lg {
      width: 82%;
    }
    .section-loading-bar--md {
      width: 66%;
    }
    .section-loading-bar--sm {
      width: 46%;
    }
    .section-loading-caption {
      margin: 0;
      font: italic 0.9rem var(--font-body);
      color: var(--ink-muted);
    }
    @keyframes app-loading-shimmer {
      from {
        background-position: 100% 0;
      }
      to {
        background-position: -100% 0;
      }
    }
    [data-effects-paused='true'] .section-loading-bar {
      animation: none;
      background: var(--surface-subtle);
    }
    @media (prefers-reduced-motion: reduce) {
      .section-loading-bar {
        animation: none;
        background: var(--surface-subtle);
      }
    }
  `,
  template: `
    <section
      class="cinema-slide section-loading"
      [id]="sectionId()"
      [attr.aria-label]="label()"
      aria-busy="true"
      [attr.data-testid]="sectionId() + '-section'"
    >
      <div
        class="section-loading-card"
        role="status"
        aria-live="polite"
        [attr.data-testid]="sectionId() + '-loading'"
      >
        <span class="section-loading-kicker">{{ label() }}</span>
        <div class="section-loading-bars" aria-hidden="true">
          <span class="section-loading-bar section-loading-bar--lg"></span>
          <span class="section-loading-bar section-loading-bar--md"></span>
          <span class="section-loading-bar section-loading-bar--sm"></span>
        </div>
        <p class="section-loading-caption">{{ copy().sectionState.loadingSubtitle }}</p>
        <span class="sr-only">{{ copy().sectionState.loadingAnnouncementPrefix }}{{ label() }}</span>
      </div>
    </section>
  `,
})
export class SectionLoadingFallbackComponent {
  protected readonly copy = inject(LocaleService).copy;
  readonly sectionId = input.required<string>();
  readonly label = input.required<string>();
}
