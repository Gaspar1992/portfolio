import { Component, inject, input, output } from '@angular/core';
import { type Locale, LocaleService } from '@core';

export interface PlaybillFeaturedProject {
  id?: string;
  name: string;
}

@Component({
  selector: 'app-playbill-cv-card',
  template: `
    <aside class="playbill-cv-aside" data-testid="playbill-cv-card">
      <div class="playbill-cv-card-inner">
        <div>
          <h4 class="cv-card-heading">{{ copy().playbill.cvCardHeading }}</h4>
          @if (careerSummaryLine()) {
            <p class="cv-card-metrics" data-testid="playbill-cv-metrics">
              {{ careerSummaryLine() }}
            </p>
          }

          @if (featuredProjects().length > 0) {
            <p class="cv-card-section-label deco-kicker deco-kicker--accent">
              {{ copy().playbill.featuredProjectsHeading }}
            </p>
            <ul class="cv-featured-list deco-list" data-testid="playbill-featured-projects">
              @for (project of featuredProjects(); track project.id ?? project.name) {
                <li class="cv-featured-item">
                  <span class="cv-featured-diamond" aria-hidden="true">◆</span>
                  <span>{{ project.name }}</span>
                </li>
              }
            </ul>
          }
        </div>

        <div class="cv-card-footer">
          <div class="cv-edition-row">
            <span class="cv-edition-label deco-kicker deco-kicker--bronze">{{ copy().playbill.editionLabel }}</span>
            <!-- biome-ignore lint/a11y/useSemanticElements: Preserves compact Art Deco edition switch -->
            <div
              class="cv-edition-group deco-segmented"
              role="group"
              [attr.aria-label]="copy().playbill.editionGroupAriaLabel"
            >
              <button
                type="button"
                class="cv-edition-btn deco-segmented-btn"
                [class.is-active]="cvEdition() === 'en'"
                [attr.aria-pressed]="cvEdition() === 'en'"
                data-testid="playbill-cv-edition-en"
                (click)="editionChange.emit('en')"
              >
                EN
              </button>
              <button
                type="button"
                class="cv-edition-btn deco-segmented-btn"
                [class.is-active]="cvEdition() === 'es'"
                [attr.aria-pressed]="cvEdition() === 'es'"
                data-testid="playbill-cv-edition-es"
                (click)="editionChange.emit('es')"
              >
                ES
              </button>
            </div>
          </div>

          <a
            [href]="selectedCvPath()"
            download
            class="playbill-download-btn deco-btn"
            data-testid="playbill-download-cv"
          >
            {{ selectedDownloadLabel() }}
          </a>
        </div>
      </div>
    </aside>
  `,
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        --l: color-mix(in srgb, var(--accent-gold), transparent 62%);
        --ls: color-mix(in srgb, var(--accent-gold), transparent 76%);
      }

      .playbill-cv-aside,
      .playbill-cv-card-inner,
      .cv-featured-list,
      .cv-card-footer {
        display: flex;
        flex-direction: column;
      }

      .playbill-cv-aside {
        flex: 1;
        border: 1px solid var(--border-control-gold);
        background: var(--surface-subtle);
        padding: 4px;
      }

      .playbill-cv-card-inner {
        flex: 1;
        justify-content: space-between;
        gap: 0.95rem;
        padding: 1rem;
        border: 1px solid var(--l);
        background: var(--surface-card);
      }

      .cv-card-heading {
        margin: 0 0 0.7rem;
        padding-bottom: 0.6rem;
        border-bottom: 1px solid var(--l);
        font: 600 1rem var(--font-display);
        letter-spacing: 0.1em;
        text-transform: uppercase;
      }

      .cv-card-metrics {
        margin: 0 0 0.85rem;
        font-size: 0.85rem;
        font-weight: 700;
        line-height: 1.5;
      }

      .cv-featured-list {
        margin-top: 0.45rem;
        padding-top: 0.5rem;
        border-top: 1px solid var(--ls);
        gap: 0.45rem;
      }

      .cv-featured-item {
        display: flex;
        gap: 0.45rem;
        padding-bottom: 0.45rem;
        border-bottom: 1px solid var(--ls);
        font-size: 0.84rem;
        &:last-child {
          padding-bottom: 0;
          border-bottom: 0;
        }
      }

      .cv-featured-diamond {
        color: var(--accent-gold);
        font-size: 0.7rem;
        line-height: 1.65;
      }

      .cv-card-footer {
        padding-top: 0.8rem;
        border-top: 1px solid var(--l);
        gap: 0.7rem;
      }

      .cv-edition-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
      }

      .cv-edition-group {
        flex-wrap: wrap;
      }

      .cv-edition-btn {
        min-width: 44px;
        min-height: 44px;
        padding: 0.45rem 0.75rem;
        border-left: 1px solid var(--border-control-gold);
        &:first-child {
          border-left: 0;
        }
      }

      .playbill-download-btn {
        width: 100%;
        padding: 0.6rem 1rem;
        font-size: 0.72rem;
        border-color: var(--border-control-gold-strong);
      }
    `,
  ],
})
export class PlaybillCvCardComponent {
  readonly copy = inject(LocaleService).copy;
  readonly careerSummaryLine = input<string | null | undefined>(null);
  readonly featuredProjects = input<ReadonlyArray<PlaybillFeaturedProject>>([]);
  readonly cvEdition = input<Locale>('en');
  readonly selectedCvPath = input.required<string>();
  readonly selectedDownloadLabel = input.required<string>();
  readonly editionChange = output<Locale>();
}
