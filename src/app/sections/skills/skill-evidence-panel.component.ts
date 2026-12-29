import {
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { LocaleService, type ProfileExperience, type ProfileProject } from '@core';
import { DateRangePipe } from '@core/pipes/date-range.pipe';
import { formatSkillDisplayLabel } from '@core/utils/profile-curation.mjs';
import { resolveSkillSlug } from '@core/utils/skill-slug';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';

export interface SkillEvidence {
  experiences: ProfileExperience[];
  projects: ProfileProject[];
}

@Component({
  selector: 'app-skill-evidence-panel',
  imports: [DateRangePipe, SectionCopyLinkComponent],
  template: `
    <div
      #evidencePanel
      id="skill-evidence-panel"
      class="evidence-panel"
      role="region"
      tabindex="-1"
      aria-labelledby="skill-evidence-title"
      (keydown.escape)="onEscape($event)"
      data-testid="skill-evidence-panel">
      <div class="evidence-panel-inner">
        <div class="evidence-panel-header">
          <h4 id="skill-evidence-title" class="evidence-panel-title">{{ copy().skillEvidence.titlePrefix }}{{ displaySkillName() }}</h4>
          <div class="evidence-panel-actions">
            <app-section-copy-link
              [sectionId]="copySectionId()"
              [sectionLabel]="copy().skillEvidence.titlePrefix + displaySkillName()"
              buttonTestId="skill-evidence-copy-link" />
            <button
              type="button"
              class="evidence-close-btn"
              [attr.aria-label]="copy().skillEvidence.closeAriaLabel"
              (click)="panelClose.emit()"
              data-testid="evidence-close-btn">
              <span aria-hidden="true">×</span>
            </button>
          </div>
        </div>

        @if (evidence().experiences.length > 0) {
          <div class="evidence-subsection" data-testid="evidence-experience-group">
            <p class="evidence-subsection-label">{{ copy().skillEvidence.experienceHeading }} ({{ evidence().experiences.length }})</p>
            <ul class="evidence-list" role="list">
              @for (exp of evidence().experiences; track exp.id) {
                <li class="evidence-list-item">
                  <button
                    type="button"
                    class="evidence-entry-btn"
                    (click)="experienceSelect.emit(exp.id)"
                    data-testid="evidence-experience-item">
                    <span class="evidence-entry-main">
                      <strong>{{ exp.title }}</strong> — <em>{{ exp.company }}</em>
                      <span class="evidence-entry-meta">({{ exp.startDate | dateRange:exp.endDate:exp.isCurrent }})</span>
                    </span>
                    <span class="evidence-entry-arrow" aria-hidden="true">→</span>
                  </button>
                </li>
              }
            </ul>
            <div class="evidence-actions">
              <button
                type="button"
                class="evidence-jump-btn"
                (click)="viewAllExperiences.emit()"
                data-testid="evidence-view-experience">
                {{ copy().skillEvidence.viewInExperience }}
              </button>
            </div>
          </div>
        }

        @if (evidence().projects.length > 0) {
          <div class="evidence-subsection" data-testid="evidence-projects-group">
            <p class="evidence-subsection-label">{{ copy().skillEvidence.projectsHeading }} ({{ evidence().projects.length }})</p>
            <ul class="evidence-list" role="list">
              @for (project of evidence().projects; track project.id) {
                <li class="evidence-list-item">
                  <button
                    type="button"
                    class="evidence-entry-btn"
                    (click)="projectSelect.emit(project.id)"
                    data-testid="evidence-project-item">
                    <span class="evidence-entry-main">
                      <strong>{{ project.name }}</strong>
                      <span class="evidence-entry-meta">— {{ getProjectSubtitle(project) }}</span>
                    </span>
                    <span class="evidence-entry-arrow" aria-hidden="true">→</span>
                  </button>
                </li>
              }
            </ul>
            <div class="evidence-actions">
              <button
                type="button"
                class="evidence-jump-btn"
                (click)="viewAllProjects.emit()"
                data-testid="evidence-view-projects">
                {{ copy().skillEvidence.viewInProjects }}
              </button>
            </div>
          </div>
        }

        @if (evidence().experiences.length === 0 && evidence().projects.length === 0) {
          <p class="evidence-empty" data-testid="evidence-empty">
            {{ copy().skillEvidence.emptyPrefix }}{{ displaySkillName() }}{{ copy().skillEvidence.emptySuffix }}
          </p>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .evidence-panel {
        max-width: 1000px;
        margin: 1.5rem auto 0;
        padding: 4px;
        background: var(--surface-elevated);
        border: 1.5px solid var(--accent-gold);
        box-shadow: var(--shadow-md);
        animation: evidencePanelReveal 0.22s ease-out;

        &:focus-visible {
          outline: 2px solid var(--accent-gold-strong);
          outline-offset: 3px;
        }
      }

      .evidence-panel-inner {
        border: 1px solid color-mix(in srgb, var(--accent-gold), transparent 45%);
        padding: clamp(1rem, 3vw, 1.5rem);
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
      }

      .evidence-panel-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        padding-block-end: 0.75rem;
        border-block-end: 1px solid color-mix(in srgb, var(--accent-gold), transparent 55%);
      }

      .evidence-panel-title {
        margin: 0;
        font-family: var(--font-display);
        font-size: clamp(1rem, 2.2vw, 1.2rem);
        letter-spacing: 0.1em;
        color: var(--ink-primary);
        text-transform: none;
      }

      .evidence-panel-actions {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        flex-shrink: 0;
      }

      .evidence-close-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 1.85rem;
        height: 1.85rem;
        flex-shrink: 0;
        border: 1px solid var(--border-control-gold);
        background: transparent;
        color: var(--ink-secondary);
        font-size: 1.15rem;
        line-height: 1;
        cursor: pointer;
        transition:
          background-color var(--transition-fast),
          color var(--transition-fast),
          border-color var(--transition-fast);

        &:hover,
        &:focus-visible {
          background: var(--accent-gold-fill);
          color: var(--ink-on-accent);
          border-color: var(--accent-gold-strong);
        }
      }

      .evidence-subsection {
        display: flex;
        flex-direction: column;
        gap: 0.55rem;
      }

      .evidence-subsection-label {
        margin: 0;
        font-family: var(--font-display);
        font-size: 0.72rem;
        font-weight: 600;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: var(--ink-bronze);
      }

      .evidence-list {
        list-style: none;
        margin: 0;
        padding: 0;
        border-block: 1px solid color-mix(in srgb, var(--accent-gold), transparent 65%);
      }

      .evidence-list-item + .evidence-list-item {
        border-block-start: 1px solid color-mix(in srgb, var(--accent-gold), transparent 72%);
      }

      .evidence-entry-btn {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.65rem 0.45rem;
        border: 0;
        background: transparent;
        color: var(--ink-primary);
        font-family: var(--font-body);
        font-size: 0.92rem;
        line-height: 1.5;
        text-align: left;
        cursor: pointer;
        transition: background-color var(--transition-fast), color var(--transition-fast);

        &:hover,
        &:focus-visible {
          background: color-mix(in srgb, var(--accent-gold), transparent 88%);
        }

        strong {
          font-weight: 600;
        }

        em {
          font-style: italic;
        }
      }

      .evidence-entry-main {
        min-width: 0;
      }

      .evidence-entry-meta {
        color: var(--ink-muted);
        margin-inline-start: 0.25rem;
      }

      .evidence-entry-arrow {
        flex-shrink: 0;
        color: var(--ink-accent);
        font-family: var(--font-display);
        font-size: 0.85rem;
      }

      .evidence-actions {
        display: flex;
        justify-content: flex-end;
        padding-block-start: 0.15rem;
      }

      .evidence-jump-btn {
        border: 0;
        background: transparent;
        padding: 0.25rem 0.15rem;
        font-family: var(--font-display);
        font-size: 0.72rem;
        font-weight: 600;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--ink-accent);
        cursor: pointer;
        border-block-end: 1px solid transparent;
        transition: border-color var(--transition-fast), color var(--transition-fast);

        &:hover,
        &:focus-visible {
          border-block-end-color: var(--accent-gold);
        }
      }

      .evidence-empty {
        margin: 0;
        font-size: 0.92rem;
        color: var(--ink-muted);
        font-style: italic;
      }

      @keyframes evidencePanelReveal {
        from {
          opacity: 0;
          transform: translateY(-6px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }

      @media (max-width: 1024px), (pointer: coarse) {
        .evidence-close-btn {
          min-width: var(--touch-target-min, 44px);
          min-height: var(--touch-target-min, 44px);
          width: var(--touch-target-min, 44px);
          height: var(--touch-target-min, 44px);
        }

        .evidence-entry-btn {
          min-height: var(--touch-target-min, 44px);
        }

        .evidence-jump-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: var(--touch-target-min, 44px);
          min-height: var(--touch-target-min, 44px);
          padding: 0.5rem 0.75rem;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .evidence-panel,
        .evidence-close-btn,
        .evidence-entry-btn,
        .evidence-jump-btn {
          animation: none;
          transition: none;
          transform: none;
        }
      }
    `,
  ],
})
export class SkillEvidencePanelComponent {
  private readonly localeService = inject(LocaleService);
  private readonly panelRef = viewChild<ElementRef<HTMLElement>>('evidencePanel');
  readonly copy = this.localeService.copy;

  readonly skillName = input.required<string>();
  readonly evidence = input.required<SkillEvidence>();
  readonly displaySkillName = computed(() =>
    formatSkillDisplayLabel(this.skillName(), this.localeService.locale())
  );

  readonly copySectionId = computed(() => {
    const slug = resolveSkillSlug(this.skillName());
    return slug ? `skills/${slug}` : 'skills';
  });

  readonly panelClose = output<void>();
  readonly experienceSelect = output<string>();
  readonly viewAllExperiences = output<void>();
  readonly projectSelect = output<string>();
  readonly viewAllProjects = output<void>();

  focusPanel(options?: FocusOptions): void {
    const panel = this.panelRef()?.nativeElement;
    if (panel && typeof panel.focus === 'function') {
      panel.focus(options);
    }
  }

  onEscape(event: Event): void {
    event.stopPropagation();
    this.panelClose.emit();
  }

  private static readonly GITHUB_HOSTS = new Set(['github.com', 'www.github.com']);
  private static readonly YOUTUBE_HOSTS = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'youtu.be',
  ]);

  getProjectSubtitle(project: ProfileProject): string {
    if (project.category) return project.category;
    if (project.url) {
      try {
        const parsed = new URL(project.url);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          const host = parsed.hostname.toLowerCase();
          if (SkillEvidencePanelComponent.GITHUB_HOSTS.has(host)) return 'GitHub · Open Source';
          if (SkillEvidencePanelComponent.YOUTUBE_HOSTS.has(host)) return 'YouTube';
        }
      } catch {
        // Ignore malformed URLs
      }
    }
    return project.associatedWith ?? this.copy().skillEvidence.featuredProductionFallback;
  }
}
