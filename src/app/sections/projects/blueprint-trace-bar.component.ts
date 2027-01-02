import { Component, computed, inject, input, output } from '@angular/core';
import { LocaleService, type ProfileProjectTraceStep } from '@core';

@Component({
  selector: 'app-blueprint-trace-bar',
  template: `
    @if (activeStep(); as step) {
      <div
        class="blueprint-trace-bar print-hidden"
        role="region"
        [attr.aria-label]="copy().projects.traceRegionAriaLabel"
        (keydown)="onKeydown($event)"
        data-testid="blueprint-trace-bar">
        <div class="trace-header">
          <div class="trace-meta">
            <span class="trace-kicker">{{ copy().projects.traceKicker }}</span>
            <span class="trace-counter" data-testid="trace-step-indicator">
              {{ copy().projects.traceStepLabel }} {{ formattedCounter() }}
            </span>
          </div>

          <div class="trace-controls">
            <button
              type="button"
              class="trace-btn"
              [attr.aria-label]="copy().projects.tracePrevAria"
              (click)="previousStep.emit()"
              data-testid="trace-prev-btn">
              {{ copy().projects.tracePrev }}
            </button>
            <button
              type="button"
              class="trace-btn trace-btn--primary"
              [class.is-playing]="playing()"
              [disabled]="autoPlayDisabled()"
              [attr.aria-pressed]="playing()"
              [attr.aria-label]="playing() ? copy().projects.tracePauseAria : copy().projects.tracePlayAria"
              [attr.title]="autoPlayDisabled() ? copy().projects.traceAutoplayBlockedHint : null"
              (click)="togglePlay.emit()"
              data-testid="trace-play-btn">
              {{ playing() ? copy().projects.tracePause : copy().projects.tracePlay }}
            </button>
            <button
              type="button"
              class="trace-btn"
              [attr.aria-label]="copy().projects.traceNextAria"
              (click)="nextStep.emit()"
              data-testid="trace-next-btn">
              {{ copy().projects.traceNext }}
            </button>
          </div>
        </div>

        <p class="trace-title" data-testid="trace-step-title">{{ step.title }}</p>
        <p class="trace-summary" data-testid="trace-step-summary">{{ step.summary }}</p>

        @if (autoPlayDisabled()) {
          <p class="trace-hint" data-testid="trace-autoplay-hint">
            {{ copy().projects.traceAutoplayBlockedHint }}
          </p>
        }

        <p
          class="sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-testid="trace-live-status">{{ liveAnnouncement() }}</p>
      </div>
    }
  `,
  styles: [
    `
      :host { display: block; }

      .blueprint-trace-bar {
        margin-top: 0.45rem;
        padding: 0.65rem 0.75rem;
        border: 1px solid color-mix(in srgb, var(--color-gold), transparent 35%);
        border-left: 3px solid var(--accent-gold-strong);
        background: var(--surface-card);
      }

      .trace-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
      }

      .trace-meta {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 0.5rem;
        font-family: var(--font-display);
        text-transform: uppercase;
      }

      .trace-kicker {
        font-size: 0.66rem;
        font-weight: 700;
        letter-spacing: 0.14em;
        color: var(--ink-primary);
      }

      .trace-counter {
        font-size: 0.64rem;
        font-weight: 600;
        letter-spacing: 0.12em;
        color: var(--ink-accent);
      }

      .trace-controls {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
      }

      .trace-btn {
        appearance: none;
        min-height: 1.85rem;
        padding: 0.28rem 0.55rem;
        border: 1px solid var(--border-control-gold);
        background: var(--surface-elevated);
        color: var(--ink-primary);
        font: 600 0.62rem/1 var(--font-display);
        letter-spacing: 0.12em;
        text-transform: uppercase;
        cursor: pointer;
        transition: background-color var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast);

        &:hover:not(:disabled),
        &:focus-visible:not(:disabled) {
          background: var(--accent-gold-fill);
          color: var(--ink-on-accent);
          border-color: var(--accent-gold-strong);
        }

        &:disabled {
          opacity: 0.52;
          cursor: not-allowed;
        }
      }

      .trace-btn--primary {
        background: var(--accent-gold-fill);
        color: var(--ink-on-accent);
        border-color: var(--accent-gold-strong);

        &:hover:not(:disabled),
        &:focus-visible:not(:disabled) {
          background: var(--accent-gold-strong);
        }
      }

      .trace-title {
        margin: 0.5rem 0 0;
        font-family: var(--font-display);
        font-size: 0.66rem;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--ink-primary);
      }

      .trace-summary {
        margin: 0.25rem 0 0;
        font-size: 0.8rem;
        line-height: 1.48;
        color: var(--ink-secondary);
      }

      .trace-hint {
        margin: 0.35rem 0 0;
        font-size: 0.72rem;
        font-style: italic;
        line-height: 1.4;
        color: var(--ink-accent);
      }

      @media (max-width: 1024px), (pointer: coarse) {
        .trace-btn {
          min-height: var(--touch-target-min, 44px);
          padding: 0.45rem 0.75rem;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .trace-btn { transition: none; }
      }
    `,
  ],
})
export class BlueprintTraceBarComponent {
  readonly copy = inject(LocaleService).copy;

  readonly steps = input.required<ReadonlyArray<ProfileProjectTraceStep>>();
  readonly activeIndex = input.required<number>();
  readonly playing = input<boolean>(false);
  readonly autoPlayDisabled = input<boolean>(false);

  readonly previousStep = output<void>();
  readonly nextStep = output<void>();
  readonly togglePlay = output<void>();
  readonly stepSelected = output<number>();
  readonly exitTrace = output<void>();

  readonly activeStep = computed<ProfileProjectTraceStep | null>(() => {
    const list = this.steps();
    const index = this.activeIndex();
    if (index < 0 || index >= list.length) return null;
    return list[index] ?? null;
  });

  readonly formattedCounter = computed<string>(() => {
    const total = this.steps().length;
    if (total === 0) return '00 / 00';
    const current = Math.min(Math.max(this.activeIndex() + 1, 1), total);
    return `${String(current).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  });

  readonly liveAnnouncement = computed<string>(() => {
    const step = this.activeStep();
    if (!step) return '';
    return `${this.copy().projects.traceStepLabel} ${this.formattedCounter()} — ${step.title}: ${step.summary}`;
  });

  onKeydown(event: KeyboardEvent): void {
    const total = this.steps().length;
    if (total === 0) return;

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      event.stopPropagation();
      this.previousStep.emit();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      event.stopPropagation();
      this.nextStep.emit();
    } else if (event.key === 'Home') {
      event.preventDefault();
      event.stopPropagation();
      this.stepSelected.emit(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      event.stopPropagation();
      this.stepSelected.emit(total - 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.exitTrace.emit();
    }
  }
}
