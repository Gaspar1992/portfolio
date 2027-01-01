import { Component, computed, inject, input, output } from '@angular/core';
import { type Locale, LocaleService, type UiCopy } from '@core';
import { LocaleToggleGroupComponent } from '../locale-toggle-group/locale-toggle-group.component';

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
  imports: [LocaleToggleGroupComponent],
  template: `
    <div class="cv-sticky-action-bar" data-testid="playbill-cv-sticky-bar">
      <div class="cv-edition-control">
        <span class="cv-edition-label deco-kicker deco-kicker--bronze">{{ copy().playbill.editionLabel }}</span>
        <app-locale-toggle-group
          variant="edition"
          [selectedLocale]="cvEdition()"
          [groupAriaLabel]="copy().playbill.editionGroupAriaLabel"
          enTestId="playbill-cv-tab-edition-en"
          esTestId="playbill-cv-tab-edition-es"
          (localeSelect)="editionSelected.emit($event)"
        />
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

    <div
      class="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      [attr.lang]="uiLocale()"
      data-testid="playbill-cv-edition-status"
    >{{ statusMessage() }}</div>

    <div class="cv-folio-card" [attr.lang]="folioContentLang()">
      @if (isLoading()) {
        <p
          class="cv-folio-status cv-folio-status--loading"
          [attr.lang]="uiLocale()"
          data-testid="playbill-cv-edition-loading"
        >
          {{ copy().playbill.cvEditionLoadingNotice }}
        </p>
      } @else if (hasLoadError()) {
        <div
          class="cv-folio-status cv-folio-status--fallback"
          [attr.lang]="uiLocale()"
          data-testid="playbill-cv-edition-fallback"
        >
          <p class="cv-folio-status-text">
            {{ copy().playbill.cvEditionFallbackNotice }}
          </p>
          <button
            type="button"
            class="cv-folio-retry-btn deco-btn"
            [disabled]="isLoading()"
            data-testid="playbill-cv-edition-retry"
            (click)="retryEditionLoad.emit()"
          >
            {{
              isLoading()
                ? copy().sectionState.retryingButton
                : copy().sectionState.localeSwitchRetryButton
            }}
          </button>
        </div>
      }

      <div class="cv-folio-header">
        <div>
          <p class="cv-folio-kicker deco-kicker deco-kicker--accent">{{ resolvedFolioCopy().playbill.cvFolioKicker }}</p>
          <h4 class="cv-folio-name">{{ fullName() }}</h4>
          @if (headline()) {
            <p class="cv-folio-headline">{{ headline() }}</p>
          }
        </div>
        @if (location()) {
          <span class="cv-folio-location deco-kicker deco-kicker--bronze">{{ location() }}</span>
        }
      </div>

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
          <p class="cv-card-section-label deco-kicker deco-kicker--accent">{{ resolvedFolioCopy().playbill.keySkillsHeading }}</p>
          <ul class="cv-skills-list deco-list">
            @for (skill of featuredSkills(); track skill) {
              <li class="cv-skill-chip">{{ skill }}</li>
            }
          </ul>
        </div>
      }

      @if (featuredProjects().length > 0) {
        <div class="cv-folio-block">
          <p class="cv-card-section-label deco-kicker deco-kicker--accent">{{ resolvedFolioCopy().playbill.featuredProjectsHeading }}</p>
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
            {{ resolvedFolioCopy().playbill.experienceHighlightsHeading }}
          </p>
          <div class="cv-experience-grid">
            @for (role of recentExperience(); track role.id) {
              <article class="cv-experience-tile">
                @if (role.period) {
                  <p class="cv-experience-period deco-kicker deco-kicker--accent">{{ role.period }}</p>
                }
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

      <div class="cv-folio-footer">
        <p class="cv-folio-note">{{ resolvedFolioCopy().playbill.verifiedSourceNote }}</p>
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        --pb-line: color-mix(in srgb, var(--accent-gold), transparent 62%);
        --pb-line-soft: color-mix(in srgb, var(--accent-gold), transparent 76%);
        display: block;
      }

      .cv-sticky-action-bar {
        position: sticky;
        top: 0;
        z-index: 2;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.65rem 0.85rem;
        padding: 0.55rem 0;
        background: var(--surface-card);
        border-bottom: 1px solid var(--pb-line);
      }

      .cv-edition-control {
        display: flex;
        align-items: center;
        gap: 0.65rem;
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
      .cv-folio-status--fallback {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
      }

      .cv-folio-card {
        margin-top: 0.75rem;
        border: 1px solid var(--pb-line);
        background: var(--surface-elevated);
        padding: 1.15rem;
        gap: 1rem;
      }

      .cv-folio-status {
        margin: 0;
        padding: 0.55rem 0.75rem;
        border: 1px solid var(--pb-line);
        background: var(--surface-card);
        font-size: 0.78rem;
        line-height: 1.45;
        color: var(--ink-muted);
      }

      .cv-folio-status--fallback {
        gap: 0.6rem 0.9rem;
        border-color: var(--color-warning);
        background: color-mix(in srgb, var(--color-warning), transparent 88%);
        color: var(--ink-primary);
      }

      .cv-folio-status-text {
        margin: 0;
        flex: 1 1 14rem;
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

      .playbill-primary-btn,
      .cv-folio-retry-btn {
        min-height: 44px;
        padding: 0.55rem 0.95rem;
        font-size: 0.72rem;
        letter-spacing: 0.13em;
        border-color: var(--border-control-gold-strong);
      }

      .cv-folio-retry-btn {
        min-width: 44px;
        background: var(--surface-card);
        flex-shrink: 0;

        &:is(:hover, :focus-visible) {
          background: var(--accent-gold-fill);
          border-color: var(--accent-gold-strong);
          color: var(--ink-on-accent);
        }

        &:disabled {
          opacity: 0.7;
          cursor: wait;
        }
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

      @media (max-width: 640px) {
        .cv-sticky-action-bar {
          flex-wrap: nowrap;
          padding: 0.4rem 0;
          gap: 0.5rem;
        }

        .cv-edition-control {
          flex-shrink: 0;
          gap: 0;
        }

        .cv-edition-label {
          display: none;
        }

        .playbill-primary-btn {
          flex: 1 1 auto;
          min-width: 0;
          padding: 0.45rem 0.55rem;
          font-size: 0.64rem;
          letter-spacing: 0.08em;
          text-align: center;
          line-height: 1.25;
        }

        .cv-folio-card {
          margin-top: 0.55rem;
          padding: 0.9rem;
          gap: 0.8rem;
        }
      }
    `,
  ],
})
export class PlaybillCvFolioComponent {
  private readonly localeService = inject(LocaleService);
  readonly copy = this.localeService.copy;
  readonly uiLocale = this.localeService.locale;

  readonly folioCopy = input<UiCopy | null>(null);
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
  readonly isLoading = input<boolean>(false);
  readonly hasLoadError = input<boolean>(false);

  readonly resolvedFolioCopy = computed(() => this.folioCopy() ?? this.copy());
  readonly folioContentLang = computed<Locale>(() =>
    this.isLoading() || this.hasLoadError() ? this.uiLocale() : this.cvEdition()
  );
  readonly statusMessage = computed(() => {
    if (this.isLoading()) {
      return this.copy().playbill.cvEditionLoadingNotice;
    }
    if (this.hasLoadError()) {
      return this.copy().playbill.cvEditionFallbackNotice;
    }
    return '';
  });

  readonly editionSelected = output<Locale>();
  readonly retryEditionLoad = output<void>();
}
