import { Component, inject, input, output } from '@angular/core';
import { type Locale, LocaleService } from '@core';

export interface PlaybillProofMetric {
  id: string;
  value: string;
  label: string;
}

export interface PlaybillFeaturedProject {
  id?: string;
  name: string;
  category: string | null;
  description: string | null;
}

export interface PlaybillExperienceHighlight {
  id: string;
  title: string;
  company: string | null;
  period: string;
  summary: string | null;
}

@Component({
  selector: 'app-playbill-cv-folio',
  template: `
    <div class="cv-folio-card">
      <header class="cv-folio-header">
        <div>
          <p class="cv-folio-kicker deco-kicker deco-kicker--accent">{{ copy().playbill.cvFolioKicker }}</p>
          <h4 class="cv-folio-name">{{ fullName() }}</h4>
          @if (headline()) {
            <p class="cv-folio-headline">{{ headline() }}</p>
          }
        </div>
        @if (location()) {
          <span class="cv-folio-location deco-kicker deco-kicker--bronze">{{ location() }}</span>
        }
      </header>

      @if (executiveSummary()) {
        <p class="cv-folio-summary">{{ executiveSummary() }}</p>
      }

      @if (proofMetrics().length > 0) {
        <ul class="cv-folio-metrics deco-list">
          @for (metric of proofMetrics(); track metric.id) {
            <li class="cv-folio-metric">
              <span class="cv-folio-metric-value">{{ metric.value }}</span>
              <span class="cv-folio-metric-label deco-kicker deco-kicker--bronze">{{ metric.label }}</span>
            </li>
          }
        </ul>
      }

      @if (featuredSkills().length > 0) {
        <div class="cv-folio-block">
          <p class="cv-card-section-label deco-kicker deco-kicker--accent">{{ copy().playbill.keySkillsHeading }}</p>
          <ul class="cv-skills-list deco-list">
            @for (skill of featuredSkills(); track skill) {
              <li class="cv-skill-chip">{{ skill }}</li>
            }
          </ul>
        </div>
      }

      @if (featuredProjects().length > 0) {
        <div class="cv-folio-block">
          <p class="cv-card-section-label deco-kicker deco-kicker--accent">{{ copy().playbill.featuredProjectsHeading }}</p>
          <div class="cv-projects-grid" data-testid="playbill-cv-featured-projects">
            @for (project of featuredProjects(); track project.id ?? project.name) {
              <article class="cv-project-tile">
                <div class="cv-project-tile-header">
                  <span class="cv-featured-diamond" aria-hidden="true">◆</span>
                  <h5 class="cv-project-tile-title">{{ project.name }}</h5>
                </div>
                @if (project.category) {
                  <p class="cv-project-tile-meta deco-kicker deco-kicker--accent">{{ project.category }}</p>
                }
                @if (project.description) {
                  <p class="cv-project-tile-desc">{{ project.description }}</p>
                }
              </article>
            }
          </div>
        </div>
      }

      @if (recentExperience().length > 0) {
        <div class="cv-folio-block">
          <p class="cv-card-section-label deco-kicker deco-kicker--accent">
            {{ copy().playbill.experienceHighlightsHeading }}
          </p>
          <div class="cv-experience-grid">
            @for (role of recentExperience(); track role.id) {
              <article class="cv-experience-tile">
                <p class="cv-experience-period deco-kicker deco-kicker--accent">{{ role.period }}</p>
                <h5 class="cv-experience-title">{{ role.title }}</h5>
                <p class="cv-experience-company">{{ role.company }}</p>
                @if (role.summary) {
                  <p class="cv-experience-summary">{{ role.summary }}</p>
                }
              </article>
            }
          </div>
        </div>
      }

      <footer class="cv-folio-footer">
        <p class="cv-folio-note">{{ copy().playbill.verifiedSourceNote }}</p>
        <div class="cv-folio-actions">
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
              data-testid="playbill-cv-tab-edition-en"
              (click)="editionSelected.emit('en')"
            >
              EN
            </button>
            <button
              type="button"
              class="cv-edition-btn deco-segmented-btn"
              [class.is-active]="cvEdition() === 'es'"
              [attr.aria-pressed]="cvEdition() === 'es'"
              data-testid="playbill-cv-tab-edition-es"
              (click)="editionSelected.emit('es')"
            >
              ES
            </button>
          </div>

          <a
            [href]="selectedCvPath()"
            download
            class="playbill-primary-btn playbill-download-link deco-btn deco-btn--primary"
            data-testid="playbill-cv-tab-download"
          >
            {{ selectedDownloadLabel() }}
          </a>
        </div>
      </footer>
    </div>
  `,
  styles: [
    `
      :host {
        --pb-line: color-mix(in srgb, var(--accent-gold), transparent 62%);
        --pb-line-soft: color-mix(in srgb, var(--accent-gold), transparent 76%);
        display: block;
      }

      .cv-folio-card,
      .cv-folio-block,
      .cv-folio-metric,
      article {
        display: flex;
        flex-direction: column;
      }

      .cv-folio-header,
      .cv-folio-footer,
      .cv-folio-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem;
      }

      .cv-folio-header,
      .cv-folio-footer {
        justify-content: space-between;
      }

      .cv-folio-card {
        border: 1px solid var(--pb-line);
        background: var(--surface-elevated);
        padding: 1.15rem;
        gap: 1rem;
      }

      .cv-folio-header {
        align-items: flex-start;
        padding-bottom: 0.8rem;
        border-bottom: 1px solid var(--pb-line);
      }

      h4 {
        margin: 0;
        font: 600 1rem var(--font-display);
        letter-spacing: 0.1em;
        text-transform: uppercase;
      }

      .cv-folio-headline,
      .cv-folio-summary {
        margin: 0;
        font-size: 0.87rem;
        line-height: 1.6;
        color: var(--ink-secondary);
      }

      .cv-folio-headline {
        margin-top: 0.25rem;
        font-style: italic;
      }

      .cv-folio-metrics {
        padding: 0.7rem 0;
        border-block: 1px solid var(--pb-line);
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0.75rem;
        text-align: center;
      }

      .cv-folio-metric { gap: 0.2rem; min-width: 0; }
      .cv-folio-metric-value { font: 700 1.15rem var(--font-display); color: var(--ink-accent); }
      .cv-folio-metric-label { overflow-wrap: break-word; line-height: 1.4; }
      .cv-folio-block { gap: 0.85rem; }
      .cv-skills-list { display: flex; flex-wrap: wrap; gap: 0.45rem; }

      .cv-skill-chip {
        padding: 0.28rem 0.6rem;
        border: 1px solid var(--pb-line);
        background: var(--surface-card);
        font: 600 0.65rem var(--font-display);
        letter-spacing: 0.1em;
        text-transform: uppercase;
      }

      .cv-projects-grid,
      .cv-experience-grid {
        display: grid;
        gap: 0.7rem;
      }

      .cv-projects-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .cv-experience-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }

      article {
        border: 1px solid var(--pb-line-soft);
        background: var(--surface-card);
        padding: 0.8rem;
        gap: 0.25rem;

        p {
          margin: 0;
          font-size: 0.79rem;
          line-height: 1.45;
          color: var(--ink-secondary);
        }
      }

      .cv-project-tile-header { display: flex; align-items: center; gap: 0.4rem; }
      .cv-featured-diamond { color: var(--accent-gold); font-size: 0.7rem; line-height: 1.65; }
      h5 { margin: 0; font-size: 0.86rem; font-weight: 700; }
      .cv-experience-company { font-style: italic; color: var(--ink-bronze); }

      .cv-folio-footer { padding-top: 0.85rem; border-top: 1px solid var(--pb-line); }
      .cv-folio-note { margin: 0; font-size: 0.8rem; color: var(--ink-muted); }
      .cv-edition-group { flex-wrap: wrap; }

      .cv-edition-btn {
        min-height: 44px;
        min-width: 44px;
        padding: 0.45rem 0.75rem;
        border-left: 1px solid var(--border-control-gold);

        &:first-child { border-left: 0; }
      }

      .playbill-primary-btn {
        padding: 0.6rem 1rem;
        font-size: 0.72rem;
        letter-spacing: 0.13em;
        border-color: var(--border-control-gold-strong);
      }

      @media (max-width: 768px) {
        .cv-folio-metrics,
        .cv-projects-grid,
        .cv-experience-grid {
          grid-template-columns: 1fr;
        }

        .cv-folio-metric + .cv-folio-metric {
          padding-top: 0.65rem;
          border-top: 1px solid var(--pb-line-soft);
        }
      }
    `,
  ],
})
export class PlaybillCvFolioComponent {
  private readonly localeService = inject(LocaleService);
  readonly copy = this.localeService.copy;

  readonly fullName = input<string | undefined>(undefined);
  readonly headline = input<string | null | undefined>(undefined);
  readonly location = input<string | null | undefined>(undefined);
  readonly executiveSummary = input<string>('');
  readonly proofMetrics = input<readonly PlaybillProofMetric[]>([]);
  readonly featuredSkills = input<readonly string[]>([]);
  readonly featuredProjects = input<readonly PlaybillFeaturedProject[]>([]);
  readonly recentExperience = input<readonly PlaybillExperienceHighlight[]>([]);
  readonly cvEdition = input.required<Locale>();
  readonly selectedCvPath = input.required<string>();
  readonly selectedDownloadLabel = input.required<string>();

  readonly editionSelected = output<Locale>();
}
