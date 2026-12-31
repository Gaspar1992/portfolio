import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { LocaleService } from '@core';

@Component({
  selector: 'app-project-diagram-trigger',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="spotlight-media" data-testid="project-preview">
      <button
        type="button"
        class="diagram-trigger"
        aria-haspopup="dialog"
        [attr.aria-label]="ariaLabel()"
        (click)="inspect.emit($event.currentTarget)"
        data-testid="inspect-diagram-btn"
      >
        <img
          [src]="src()"
          [alt]="alt()"
          [attr.width]="width()"
          [attr.height]="height()"
          loading="lazy"
          decoding="async"
          class="spotlight-diagram"
          [class.diagram-auto-noir]="autoNoir()"
        />
        <span class="inspect-diagram-chip" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            class="inspect-icon"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <span>{{ copy().projects.inspectDiagram }}</span>
        </span>
      </button>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        grid-area: media;
      }

      .spotlight-media {
        border: 1px solid color-mix(in srgb, var(--color-gold), transparent 35%);
        padding: 0.5rem;
        background: var(--surface-subtle);
        box-shadow: var(--shadow-sm);
      }

      .diagram-trigger {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 0.55rem;
        width: 100%;
        padding: 0;
        border: 0;
        background: 0;
        color: var(--ink-primary);
        cursor: zoom-in;

        &:is(:hover, :focus-visible) .inspect-diagram-chip {
          background: var(--surface-inverse);
          color: var(--color-on-dark);
        }
      }

      .spotlight-diagram {
        display: block;
        width: 100%;
        height: auto;
      }

      .inspect-diagram-chip {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        padding: 0.35rem 0.7rem;
        border: 1px solid var(--color-gold);
        background: var(--color-cream-light);
        color: var(--ink-primary);
        font: 600 0.62rem var(--font-display);
        letter-spacing: 0.16em;
        text-transform: uppercase;
      }

      .inspect-icon {
        width: 0.8rem;
        height: 0.8rem;
        flex-shrink: 0;
      }

      @container section-container (max-width: 640px) {
        .spotlight-media {
          max-width: 420px;
          margin: 0 auto 1.5rem;
        }
      }
    `,
  ],
})
export class ProjectDiagramTriggerComponent {
  readonly copy = inject(LocaleService).copy;
  readonly src = input.required<string>();
  readonly alt = input.required<string>();
  readonly ariaLabel = input.required<string>();
  readonly width = input<number | undefined>(undefined);
  readonly height = input<number | undefined>(undefined);
  readonly autoNoir = input(false);
  readonly inspect = output<EventTarget | null>();
}
