import { Component, inject, input, output } from '@angular/core';
import { LocaleService } from '@core';

@Component({
  selector: 'app-blueprint-footer',
  template: `
    <div class="blueprint-footer print-hidden" [class.blueprint-footer--compact]="!expandable() && !hasTrace()">
      @if (hasTrace()) {
        <button
          type="button"
          class="blueprint-trace-btn deco-btn deco-btn--compact"
          [class.is-active]="traceActive()"
          [attr.aria-pressed]="traceActive()"
          (click)="traceToggle.emit()"
          data-testid="blueprint-trace-toggle"
        >
          {{ traceActive() ? copy().projects.exitTrace : copy().projects.traceFlow }}
        </button>
      }
      <button
        type="button"
        class="blueprint-effects-btn deco-btn deco-btn--compact"
        [attr.aria-label]="effectsPaused() ? copy().nav.resumeEffects : copy().nav.pauseEffects"
        [attr.title]="effectsPaused() ? copy().nav.resumeEffects : copy().nav.pauseEffects"
        (click)="effectsToggle.emit()"
        data-testid="blueprint-effects-toggle"
      >
        <span aria-hidden="true">{{ effectsPaused() ? '▶' : '⏸' }}</span>
      </button>
      @if (expandable()) {
        <button
          type="button"
          class="blueprint-expand-btn deco-btn deco-btn--compact"
          aria-haspopup="dialog"
          (click)="expandRequested.emit($event.currentTarget)"
          data-testid="inspect-diagram-btn"
        >
          {{ copy().projects.blueprintHint }}<span class="sr-only">: {{ projectName() }}</span>
        </button>
      }
    </div>
  `,
  styles: [
    `
      .blueprint-footer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.4rem;
        padding-top: 0.5rem;
      }

      .blueprint-footer--compact {
        justify-content: flex-end;
      }

      .blueprint-trace-btn,
      .blueprint-expand-btn,
      .blueprint-effects-btn {
        padding: 0.45rem 0.75rem;
        color: var(--ink-accent);
      }

      .blueprint-trace-btn {
        flex: 1 1 auto;
        font-size: 0.62rem;
        letter-spacing: 0.14em;

        &.is-active {
          background: var(--accent-gold-fill);
          color: var(--ink-on-accent);
          border-color: var(--accent-gold-strong);
        }
      }

      .blueprint-expand-btn {
        flex: 1 1 14rem;
        min-width: 0;
        font-size: 0.62rem;
        letter-spacing: 0.14em;
      }

      .blueprint-effects-btn {
        flex-shrink: 0;
        min-width: 2.15rem;
        min-height: 2rem;
        padding: 0.45rem 0.55rem;
        font-size: 0.78rem;
        line-height: 1;
      }
    `,
  ],
})
export class BlueprintFooterComponent {
  readonly copy = inject(LocaleService).copy;
  readonly projectName = input.required<string>();
  readonly expandable = input(true);
  readonly effectsPaused = input(false);
  readonly hasTrace = input(false);
  readonly traceActive = input(false);
  readonly expandRequested = output<EventTarget | null>();
  readonly effectsToggle = output<void>();
  readonly traceToggle = output<void>();
}
