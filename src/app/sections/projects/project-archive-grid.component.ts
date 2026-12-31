import { Component, inject, input } from '@angular/core';
import { LocaleService, resolveProjectSlug } from '@core';
import { DateRangePipe } from '@core/pipes/date-range.pipe';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import { formatSkillDisplayLabel } from '@core/utils/skill-display-labels.mjs';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';
import {
  getProjectCtaLabel,
  getProjectSrContext,
  type PortfolioProject,
} from './project-link-helpers';

export type ArchiveEmblemType = 'chip' | 'octahedron' | 'arcade';

export interface ArchiveMediaLink {
  url: string;
  label: string;
}

@Component({
  selector: 'app-project-archive-grid',
  imports: [DateRangePipe, SectionCopyLinkComponent],
  template: `
    <ul class="archive-grid" role="list" [attr.aria-label]="copy().projects.archiveGridAriaLabel">
      @for (project of projects(); track project.id) {
        @let mediaLinks = getArchiveMediaLinks(project);
        <li class="archive-list-item">
          <article
            class="archive-item"
            [id]="'project-item-' + project.id"
            [class.is-highlighted]="isHighlighted(project.id)"
            [attr.tabindex]="isHighlighted(project.id) ? -1 : null"
            [attr.aria-labelledby]="'project-' + project.id"
            data-testid="archive-project-card">
            <div class="archive-item-top">
              <svg
                aria-hidden="true"
                class="archive-emblem"
                fill="none"
                height="40"
                viewBox="0 0 44 44"
                width="40"
                data-testid="archive-project-emblem">
                @switch (getArchiveEmblemType(project)) {
                  @case ('chip') {
                    <rect x="11" y="11" width="22" height="22" class="emblem-accent" stroke-width="1.2" />
                    <rect x="15" y="15" width="14" height="14" class="emblem-ink" stroke-width="1" />
                    <path d="M18 20H26L18 24H26" class="emblem-accent" stroke-width="1.1" />
                    <path
                      d="M15 5V11M22 5V11M29 5V11M15 33V39M22 33V39M29 33V39M5 15H11M5 22H11M5 29H11M33 15H39M33 22H39M33 29H39"
                      class="emblem-ink"
                      stroke-width="1" />
                  }
                  @case ('octahedron') {
                    <polygon points="22,5 37,22 22,39 7,22" class="emblem-accent" stroke-width="1.2" />
                    <polygon points="22,5 28,22 22,39 16,22" class="emblem-ink" stroke-width="1" />
                    <line x1="7" y1="22" x2="37" y2="22" class="emblem-ink" stroke-width="1" />
                    <circle cx="22" cy="22" r="2" class="emblem-accent-fill" />
                  }
                  @default {
                    <polygon points="22,6 38,22 22,38 6,22" class="emblem-accent" stroke-width="1.2" />
                    <rect x="17" y="17" width="10" height="10" class="emblem-ink" stroke-width="1" />
                    <rect x="20" y="11" width="4" height="4" class="emblem-accent" stroke-width="1" />
                    <rect x="20" y="29" width="4" height="4" class="emblem-accent" stroke-width="1" />
                    <rect x="11" y="20" width="4" height="4" class="emblem-accent" stroke-width="1" />
                    <rect x="29" y="20" width="4" height="4" class="emblem-accent" stroke-width="1" />
                  }
                }
              </svg>
              @if (project.badge) {
                <span class="archive-era-badge" data-testid="archive-project-badge">{{ project.badge }}</span>
              }
            </div>

            <header class="archive-item-header">
              <h3 [id]="'project-' + project.id" class="archive-item-title" data-testid="project-name">{{ project.name }}</h3>
              <app-section-copy-link
                [sectionId]="'projects/' + getProjectSlug(project)"
                [sectionLabel]="project.name"
                buttonTestId="archive-project-copy-link" />
              @if (project.startDate) {
                <span class="archive-date" data-testid="archive-project-date">
                  {{ project.startDate | dateRange: project.endDate : false }}
                </span>
              }
            </header>

            @if (project.description) {
              <p class="archive-description" data-testid="archive-project-description">{{ project.description }}</p>
            }

            @if (project.narrative?.impact) {
              <blockquote class="archive-takeaway" data-testid="archive-project-takeaway">
                {{ project.narrative?.impact }}
              </blockquote>
            }

            @if (project.technologies.length > 0) {
              <ul
                class="archive-tags"
                role="list"
                [attr.aria-label]="copy().projects.archivedTechAriaLabel"
                data-testid="archive-project-tags">
                @for (tech of project.technologies.slice(0, 3); track tech) {
                  <li class="archive-tag">{{ formatSkillLabel(tech) }}</li>
                }
              </ul>
            }

            <div class="archive-footer">
              @if (mediaLinks.length > 0) {
                <div class="archive-links">
                  @for (link of mediaLinks; track link.url) {
                    <a
                      [href]="link.url"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="archive-link"
                      data-testid="project-link">
                      {{ link.label }} <span aria-hidden="true">↗</span><span class="sr-only">{{ getProjectSrContext(project) }}</span>
                    </a>
                  }
                </div>
              } @else {
                <span class="archive-badge" data-testid="project-archive-badge">{{ getProjectArchiveLabel(project) }}</span>
              }
            </div>
          </article>
        </li>
      }
    </ul>
  `,
  styles: [
    `
    :host {
      display: block;
      --gold-border: color-mix(in srgb, var(--color-gold), transparent 35%);
      --gold-line: color-mix(in srgb, var(--color-gold), transparent 60%);
    }

    .archive-list-item, .archive-item { min-width: 0; }

    .archive-date, .archive-era-badge, .archive-tag, .archive-link, .archive-badge {
      font-family: var(--font-display);
      text-transform: uppercase;
    }

    .archive-date, .archive-link { color: var(--color-gold-text); }

    .archive-grid {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1.15rem;
    }

    .archive-item { display: flex; flex-direction: column; gap: 0.75rem; height: 100%; }
    .archive-item.is-highlighted { outline: 2px solid var(--accent-gold); outline-offset: 4px; background: color-mix(in srgb, var(--accent-gold), transparent 88%); }
    .archive-list-item + .archive-list-item { border-left: 1px solid var(--gold-line); padding-left: 1.15rem; }

    .archive-item-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
    }

    .archive-emblem { flex-shrink: 0; display: block; }
    .emblem-accent { stroke: var(--color-gold); }
    .emblem-accent-fill { fill: var(--color-gold); }
    .emblem-ink { stroke: var(--ink-primary); }

    .archive-era-badge, .archive-tag { border: 1px solid var(--gold-border); background: var(--color-cream-light); font-size: 0.58rem; font-weight: 600; }
    .archive-era-badge { color: var(--ink-secondary); padding: 0.2rem 0.55rem; line-height: 1.3; letter-spacing: 0.14em; }

    .archive-item-header {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 0.35rem 0.65rem;
      padding-bottom: 0.55rem;
      border-bottom: 1px solid var(--gold-line);
    }

    .archive-item-title { margin-bottom: 0; font-size: 0.85rem; letter-spacing: 0.12em; line-height: 1.35; }
    .archive-date { font-size: 0.62rem; font-weight: 600; letter-spacing: 0.12em; white-space: nowrap; }

    .archive-description {
      margin: 0;
      font-size: 0.82rem;
      line-height: 1.5;
      color: var(--ink-secondary);
    }

    .archive-takeaway {
      margin: 0;
      padding-left: 0.7rem;
      border-left: 2px solid var(--color-gold);
      font-size: 0.82rem;
      font-style: italic;
      line-height: 1.5;
      color: var(--ink-primary);
    }

    .archive-tags {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
    }

    .archive-tag { color: var(--ink-primary); padding: 0.15rem 0.45rem; letter-spacing: 0.1em; }

    .archive-footer {
      margin-top: auto;
      padding-top: 0.65rem;
      border-top: 1px solid var(--gold-line);
    }

    .archive-links {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1.1rem;
    }

    .archive-link {
      font-size: 0.64rem;
      font-weight: 600;
      letter-spacing: 0.14em;
      padding-bottom: 0.1rem;
      border-bottom: 1px solid var(--border-control-gold);
      white-space: nowrap;
      &:hover, &:focus-visible { border-bottom-color: var(--color-gold); }
    }

    .archive-badge { font-size: 0.62rem; letter-spacing: 0.11em; color: var(--color-text-muted); }

    @container section-container (max-width: 640px) {
      .archive-grid { grid-template-columns: 1fr; gap: 0.9rem; }
      .archive-list-item + .archive-list-item {
        border-left: 0;
        padding-left: 0;
        border-top: 1px solid var(--gold-line);
        padding-top: 0.9rem;
      }
    }
  `,
  ],
})
export class ProjectArchiveGridComponent {
  private readonly highlightService = inject(SectionHighlightService);
  private readonly localeService = inject(LocaleService);
  readonly copy = this.localeService.copy;

  readonly projects = input.required<ReadonlyArray<PortfolioProject>>();
  readonly highlightedProjectId = input<string | null>(null);

  isHighlighted(projectId: string): boolean {
    return (
      this.highlightService.highlightedProjectIds().has(projectId) ||
      this.highlightedProjectId() === projectId
    );
  }

  getProjectSlug(project: PortfolioProject): string {
    return resolveProjectSlug(project);
  }

  formatSkillLabel(skillName: string): string {
    return formatSkillDisplayLabel(skillName, this.localeService.locale());
  }

  getProjectSrContext(project: PortfolioProject): string {
    return getProjectSrContext(project);
  }

  getProjectArchiveLabel(project: PortfolioProject): string {
    const base = project.ctaLabel || this.copy().projects.academicArchive;
    return project.associatedWith ? `${base} · ${project.associatedWith}` : base;
  }

  getArchiveEmblemType(project: PortfolioProject): ArchiveEmblemType {
    const fingerprint = `${project.id} ${project.badge ?? ''} ${project.name}`.toLowerCase();
    if (
      project.id === 'proj-001' ||
      fingerprint.includes('z80') ||
      fingerprint.includes('amstrad') ||
      fingerprint.includes('tradams')
    ) {
      return 'chip';
    }
    if (
      project.id === 'proj-002' ||
      fingerprint.includes('opengl') ||
      fingerprint.includes('vesper')
    ) {
      return 'octahedron';
    }
    return 'arcade';
  }

  getArchiveMediaLinks(project: PortfolioProject): ArchiveMediaLink[] {
    const rawCandidates = [project.url, ...(project.images ?? [])];
    const uniqueUrls: string[] = [];
    const seen = new Set<string>();

    for (const candidate of rawCandidates) {
      if (typeof candidate !== 'string') continue;
      const trimmed = candidate.trim();
      if (!trimmed) continue;
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      } catch {
        continue;
      }
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        uniqueUrls.push(trimmed);
      }
    }

    if (uniqueUrls.length === 0) return [];
    if (uniqueUrls.length === 1) {
      return [{ url: uniqueUrls[0], label: getProjectCtaLabel(project, this.copy().projects) }];
    }

    const prefix = this.copy().projects.watchDemoPrefix;
    return uniqueUrls.map((url, index) => ({
      url,
      label: `${prefix} ${index + 1}`,
    }));
  }
}
