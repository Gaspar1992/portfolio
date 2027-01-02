import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';
import { LocaleService } from '@core';

@Component({
  selector: 'app-section-error-fallback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styles: `
    app-section-error-fallback {
      display: contents;
    }
    @media screen {
      .section-error {
        min-height: var(--section-deferred-min-height, max(95vh, 72rem));
      }
    }
    .section-error {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 2rem 1.25rem;
    }
    .section-error-card {
      max-width: 32rem;
      width: 100%;
      text-align: center;
      padding: 2rem 1.5rem;
      border: 1px solid var(--color-border, #d4af3759);
      background: var(--surface-card, #fffcf5eb);
    }
    .section-error-card h2 {
      margin-block-end: 0.75rem;
    }
    .section-error-card p {
      margin-block-end: 1.25rem;
      line-height: 1.6;
    }
  `,
  template: `
    <section
      class="cinema-slide section-error"
      [id]="sectionId()"
      [attr.aria-label]="label()"
      [attr.data-testid]="sectionId() + '-section'"
    >
      <div class="section-error-card" role="alert">
        <h2>{{ label() }}{{ copy().app.sectionUnavailableSuffix }}</h2>
        <p>{{ copy().app.sectionLoadError }}</p>
        <button type="button" class="btn-deco section-error-reload" (click)="reload.emit()">
          {{ copy().app.reloadPage }}
        </button>
      </div>
    </section>
  `,
})
export class SectionErrorFallbackComponent {
  protected readonly copy = inject(LocaleService).copy;
  readonly sectionId = input.required<string>();
  readonly label = input.required<string>();
  readonly reload = output<void>();
}
