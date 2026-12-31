import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { LocaleService, type ProfileProject } from '@core';

@Component({
  selector: 'app-experience-related-projects',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="related-productions" data-testid="experience-related-projects">
      <span class="related-productions-label deco-kicker deco-kicker--accent">
        {{
          projects().length === 1
            ? copy().experience.relatedProductionSingular
            : copy().experience.relatedProductionsLabel
        }}
      </span>
      <ul
        class="related-productions-list deco-list"
        role="list"
        [attr.aria-label]="copy().experience.relatedProductionsAriaLabel"
      >
        @for (project of projects(); track project.id) {
          <li class="related-production-item">
            <button
              type="button"
              class="related-production-chip deco-btn"
              [attr.aria-label]="
                copy().experience.openRelatedProjectAriaPrefix +
                project.name +
                copy().experience.openRelatedProjectAriaSuffix
              "
              (click)="projectSelect.emit(project)"
              data-testid="experience-related-project-chip"
            >
              <span>{{ project.name }}</span>
              <span class="chip-arrow" aria-hidden="true">→</span>
            </button>
          </li>
        }
      </ul>
    </div>
  `,
  styles: [
    `
      .related-productions,
      .related-productions-list {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
      }

      .related-productions {
        gap: 0.55rem 0.75rem;
        margin-top: 0.9rem;
        padding-top: 0.75rem;
        border-top: 1px dashed color-mix(in srgb, var(--accent-gold), transparent 55%);
      }

      .related-productions-label {
        font-size: 0.62rem;
        letter-spacing: 0.16em;
      }

      .related-productions-list {
        gap: 0.45rem;
      }

      .related-production-chip {
        gap: 0.35rem;
        padding: 0.4rem 0.75rem;
        background: color-mix(in srgb, var(--accent-gold), transparent 90%);
        border-color: var(--accent-gold-strong);
        font-size: 0.64rem;
        letter-spacing: 0.1em;

        &:is(:hover, :focus-visible) .chip-arrow {
          transform: translateX(2px);
        }
      }

      .chip-arrow {
        font-size: 0.72rem;
        line-height: 1;
        transition: transform var(--transition-fast);
      }

      @container section-container (max-width: 720px) {
        .related-productions {
          flex-direction: column;
          align-items: flex-start;
        }
      }
    `,
  ],
})
export class ExperienceRelatedProjectsComponent {
  readonly copy = inject(LocaleService).copy;
  readonly projects = input.required<ReadonlyArray<ProfileProject>>();
  readonly projectSelect = output<ProfileProject>();
}
