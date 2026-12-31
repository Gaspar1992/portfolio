import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { LocaleService } from '@core';

@Component({
  selector: 'app-blueprint-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="blueprint-footer" [class.blueprint-footer--compact]="!expandable()">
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
    </div>
  `,
  styles: [
    `
      .blueprint-footer {
        display: flex;
        align-items: stretch;
        gap: 0.4rem;
        padding-top: 0.5rem;
      }

      .blueprint-footer--compact {
        justify-content: flex-end;
      }

      .blueprint-expand-btn,
      .blueprint-effects-btn {
        padding: 0.45rem 0.75rem;
        color: var(--ink-accent);
      }

      .blueprint-expand-btn {
        flex: 1;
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
  readonly expandRequested = output<EventTarget | null>();
  readonly effectsToggle = output<void>();
}
