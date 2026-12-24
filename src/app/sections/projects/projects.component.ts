import { Component, computed, effect, inject, signal } from '@angular/core';
import {
  DateRangePipe,
  type LinkedInProfile,
  normalizeSkillName,
  ProfileService,
  SectionHighlightService,
} from '@core';
import { SectionCopyLinkComponent } from '@layout';

type Project = LinkedInProfile['projects'][number];

@Component({
  selector: 'app-projects',
  imports: [DateRangePipe, SectionCopyLinkComponent],
  template: `
    <section
      class="section-transition projects-section"
      id="projects"
      aria-labelledby="projects-title"
      role="region"
      data-testid="projects-section">
      <div class="container">
        <div class="section-heading-row">
          <h2 class="text-center" id="projects-title">Featured Productions</h2>
          <app-section-copy-link
            sectionId="projects"
            sectionLabel="Featured Productions" />
        </div>

        <div class="divider-deco mb-6" aria-hidden="true">
          <div class="divider-icon">
            <span aria-hidden="true">❖</span>
          </div>
        </div>

        @if (sortedProjects().length === 0) {
          <p class="text-center" role="status" data-testid="projects-empty">No projects available at this time.</p>
        } @else {
          @if (featuredProjects().length > 0) {
            <ul class="spotlight-stack" role="list" aria-label="Featured projects" data-testid="projects-grid">
              @for (project of featuredProjects(); track project.id; let i = $index) {
                <li class="spotlight-list-item">
                  <article
                    class="card-deco project-card project-spotlight"
                    [id]="'project-item-' + project.id"
                    [class.is-highlighted]="isHighlighted(project.id)"
                    [attr.tabindex]="isHighlighted(project.id) ? -1 : null"
                    [attr.aria-labelledby]="'project-' + project.id"
                    data-testid="project-card">
                    <div class="project-playbill" aria-hidden="true">
                      <span class="playbill-number">{{ project.badge ? project.badge + ' · ' : '' }}PROD. {{ formatProdNumber(i + 1) }}</span>
                      <span class="playbill-platform">{{ project.category || getProjectPlatform(project) }}</span>
                    </div>

                    <div class="spotlight-body" [class.has-preview]="!!project.preview">
                      @if (project.preview) {
                        <div class="spotlight-media" data-testid="project-preview">
                          <img
                            [src]="project.preview.src"
                            [alt]="project.preview.alt"
                            [attr.width]="project.preview.width"
                            [attr.height]="project.preview.height"
                            loading="lazy"
                            decoding="async"
                            class="spotlight-diagram" />
                        </div>
                      }

                      <div class="spotlight-content">
                        <header class="project-header">
                          <h3 [id]="'project-' + project.id" data-testid="project-name">{{ project.name }}</h3>
                          <span class="project-type" data-testid="project-date">{{ project.startDate | dateRange: project.endDate : false }}</span>
                        </header>

                        @if (project.narrative) {
                          <div class="project-narrative" data-testid="project-narrative">
                            <p><strong class="narrative-label">Challenge:</strong> {{ project.narrative.challenge }}</p>
                            <p><strong class="narrative-label">Architecture:</strong> {{ project.narrative.architecture }}</p>
                            <p><strong class="narrative-label">Impact:</strong> {{ project.narrative.impact }}</p>
                          </div>
                        } @else if (project.description) {
                          <p class="project-description" data-testid="project-description">{{ project.description }}</p>
                        }

                        @if (project.technologies.length > 0) {
                          <ul class="project-tags" role="list" aria-label="Project technologies" data-testid="project-tags">
                            @for (tech of project.technologies; track tech) {
                              <li class="tag-deco" [class.is-skill-match]="isMatchingTechnology(project.id, tech)">{{ tech }}</li>
                            }
                          </ul>
                        }

                        @if (project.url) {
                          <div class="project-links" data-testid="project-links">
                            <a
                              [href]="project.url"
                              target="_blank"
                              rel="noopener noreferrer"
                              class="btn-deco"
                              data-testid="project-link">
                              <span>{{ getProjectCtaLabel(project) }}<span class="sr-only">{{ getProjectSrContext(project) }}</span></span>
                            </a>
                          </div>
                        } @else if (project.associatedWith) {
                          <div class="project-archive-meta" data-testid="project-archive-badge">
                            <span>{{ getProjectArchiveLabel(project) }}</span>
                          </div>
                        }
                      </div>
                    </div>
                  </article>
                </li>
              }
            </ul>
          }

          @if (archivedProjects().length > 0) {
            <div class="projects-archive" data-testid="projects-archive">
              <button
                type="button"
                id="projects-archive-toggle"
                class="archive-toggle"
                [attr.aria-expanded]="archiveExpanded()"
                aria-controls="projects-archive-panel"
                (click)="toggleArchive()"
                data-testid="projects-archive-toggle">
                <span class="archive-toggle-label">
                  Early Works &amp; University Archive{{ archiveYearRange() ? ' (' + archiveYearRange() + ')' : '' }} · {{ archivedProjects().length }} {{ archivedProjects().length === 1 ? 'Production' : 'Productions' }}
                </span>
                <svg
                  class="archive-chevron"
                  [class.expanded]="archiveExpanded()"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  aria-hidden="true">
                  <path d="M19 9l-7 7-7-7" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" />
                </svg>
              </button>

              @if (archiveExpanded()) {
                <div
                  id="projects-archive-panel"
                  class="archive-panel"
                  role="region"
                  aria-labelledby="projects-archive-toggle"
                  data-testid="projects-archive-panel">
                  <ul class="archive-grid" role="list" aria-label="Archived university projects">
                    @for (project of archivedProjects(); track project.id) {
                      <li class="archive-list-item">
                        <article
                          class="archive-item"
                          [id]="'project-item-' + project.id"
                          [class.is-highlighted]="isHighlighted(project.id)"
                          [attr.tabindex]="isHighlighted(project.id) ? -1 : null"
                          [attr.aria-labelledby]="'project-' + project.id"
                          data-testid="archive-project-card">
                          <h3 [id]="'project-' + project.id" class="archive-item-title" data-testid="project-name">{{ project.name }}</h3>
                          @if (project.url) {
                            <a
                              [href]="project.url"
                              target="_blank"
                              rel="noopener noreferrer"
                              class="archive-link"
                              data-testid="project-link">
                              {{ getProjectCtaLabel(project) }}<span class="sr-only">{{ getProjectSrContext(project) }}</span>
                            </a>
                          } @else {
                            <span class="archive-badge" data-testid="project-archive-badge">{{ getProjectArchiveLabel(project) }}</span>
                          }
                        </article>
                      </li>
                    }
                  </ul>
                </div>
              }
            </div>
          }
        }
      </div>
    </section>
  `,
  styles: [
    `
    .spotlight-stack {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 2rem;
    }

    .spotlight-list-item { min-width: 0; }
    .project-card {
      display: flex;
      flex-direction: column;

      &.is-highlighted {
        outline: 3px solid var(--accent-gold);
        outline-offset: 4px;
        box-shadow: 0 0 0 6px color-mix(in srgb, var(--accent-gold), transparent 72%);
      }
    }

    .archive-item.is-highlighted {
      outline: 2px solid var(--accent-gold);
      outline-offset: 4px;
      background: color-mix(in srgb, var(--accent-gold), transparent 88%);
    }

    .tag-deco.is-skill-match {
      background: var(--accent-gold-fill);
      color: var(--ink-on-accent);
      border-color: var(--accent-gold-strong);
    }

    .project-playbill {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      padding-bottom: 0.75rem;
      margin-bottom: 1.5rem;
      border-bottom: 1px solid color-mix(in srgb, var(--color-gold), transparent 55%);
      font: 700 0.72rem/1 var(--font-display);
      letter-spacing: 0.2em;
      text-transform: uppercase;
    }

    .playbill-number { color: var(--color-gold-text); }

    .playbill-platform {
      color: var(--color-gold-text);
      border: 1px solid color-mix(in srgb, var(--color-gold), transparent 40%);
      background: var(--color-cream-light);
      padding: 0.25rem 0.65rem;
      font-size: 0.64rem;
      font-weight: 500;
      letter-spacing: 0.16em;
    }

    .spotlight-body {
      display: grid;
      grid-template-columns: 1fr;
      gap: 2rem;
      align-items: start;
    }

    .spotlight-body.has-preview { grid-template-columns: minmax(240px, 5fr) minmax(0, 7fr); }

    .spotlight-media {
      border: 1px solid color-mix(in srgb, var(--color-gold), transparent 30%);
      padding: 0.4rem;
      background: var(--color-cream-light);
      box-shadow: var(--shadow-sm);
    }

    .spotlight-diagram { display: block; width: 100%; height: auto; }
    .spotlight-content { display: flex; flex-direction: column; min-width: 0; }

    .project-header {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      margin-bottom: 1.25rem;
      gap: 0.55rem;
    }

    .project-header h3 {
      margin-bottom: 0;
      font-size: clamp(1.35rem, 2.4vw, 1.85rem);
      letter-spacing: 0.14em;
    }

    .project-type {
      font: 0.68rem/1.2 var(--font-display);
      letter-spacing: 0.18em;
      text-transform: uppercase;
      padding: 0.25rem 0.7rem;
      background: var(--color-black);
      color: var(--color-on-dark);
      border: 1px solid transparent;
    }

    .project-narrative { display: flex; flex-direction: column; gap: 0.85rem; margin-bottom: 1.25rem; }
    .project-narrative p, .project-description { margin-bottom: 0; line-height: 1.65; color: var(--ink-primary); }
    .narrative-label {
      font-family: var(--font-display);
      font-size: 0.78rem;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--color-gold-text);
    }

    .project-tags {
      list-style: none;
      margin: 0 0 1.25rem;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;
    }

    .project-links { margin-top: 0.25rem; }

    .projects-archive {
      margin-top: 1.75rem;
      border: 1px solid color-mix(in srgb, var(--color-gold), transparent 45%);
      background: var(--surface-card);
    }

    .archive-toggle {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.9rem 1.35rem;
      border: 0;
      background: transparent;
      color: var(--ink-primary);
      cursor: pointer;
      font: 600 0.76rem/1.4 var(--font-display);
      letter-spacing: 0.16em;
      text-transform: uppercase;
      text-align: left;
    }

    .archive-chevron {
      width: 1rem;
      height: 1rem;
      flex-shrink: 0;
      transition: transform 0.25s ease;
      &.expanded { transform: rotate(180deg); }
    }

    .archive-panel {
      border-top: 1px solid color-mix(in srgb, var(--color-gold), transparent 60%);
      padding: 0.85rem 1.35rem;
    }

    .archive-grid {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1rem;
    }

    .archive-list-item { min-width: 0; }

    .archive-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      min-width: 0;
    }

    .archive-list-item + .archive-list-item {
      border-left: 1px solid color-mix(in srgb, var(--color-gold), transparent 65%);
      padding-left: 1rem;
    }

    .archive-item-title { margin-bottom: 0; font-size: 0.78rem; letter-spacing: 0.12em; line-height: 1.35; }

    .archive-link {
      font: 0.64rem/1.3 var(--font-display);
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--color-gold-text);
      border-bottom: 1px solid transparent;
      white-space: nowrap;
      flex-shrink: 0;
      &:hover, &:focus-visible { border-bottom-color: var(--color-gold); }
    }

    .archive-badge {
      font: 0.62rem/1.35 var(--font-display);
      letter-spacing: 0.11em;
      text-transform: uppercase;
      color: var(--color-text-muted);
      text-align: right;
    }

    @container section-container (max-width: 820px) {
      .spotlight-body.has-preview { grid-template-columns: 1fr; }
      .spotlight-media { max-width: 420px; margin-inline: auto; }
      .archive-grid { grid-template-columns: 1fr; gap: 0.75rem; }
      .archive-list-item + .archive-list-item {
        border-left: 0;
        padding-left: 0;
        border-top: 1px solid color-mix(in srgb, var(--color-gold), transparent 70%);
        padding-top: 0.75rem;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .project-card,
      .archive-item,
      .archive-chevron {
        transition: none;
        animation: none;
      }
    }
  `,
  ],
})
export class ProjectsComponent {
  private readonly highlightService = inject(SectionHighlightService);
  profile = inject(ProfileService).profile;

  readonly archiveExpanded = signal(true);

  constructor() {
    effect(() => {
      const highlighted = this.highlightService.highlightedProjectIds();
      if (highlighted.size === 0) return;
      const hasArchivedMatch = this.archivedProjects().some((project) =>
        highlighted.has(project.id)
      );
      if (hasArchivedMatch && !this.archiveExpanded()) {
        this.archiveExpanded.set(true);
      }
    });
  }

  isHighlighted(projectId: string): boolean {
    return this.highlightService.highlightedProjectIds().has(projectId);
  }

  isMatchingTechnology(projectId: string, tech: string): boolean {
    const activeSkill = this.highlightService.activeSkillName();
    if (!activeSkill || !this.isHighlighted(projectId)) return false;
    return normalizeSkillName(tech) === normalizeSkillName(activeSkill);
  }

  readonly sortedProjects = computed<Project[]>(() => {
    const projects = this.profile()?.projects ?? [];
    return [...projects].sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''));
  });

  readonly featuredProjects = computed<Project[]>(() =>
    this.sortedProjects().filter((project) => project.featured !== false)
  );

  readonly archivedProjects = computed<Project[]>(() =>
    this.sortedProjects().filter((project) => project.featured === false)
  );

  readonly archiveYearRange = computed<string>(() => {
    const years = this.archivedProjects()
      .flatMap((project) => [project.startDate, project.endDate])
      .filter((date): date is string => Boolean(date))
      .map((date) => new Date(date).getUTCFullYear())
      .filter((year) => !Number.isNaN(year));

    if (years.length === 0) return '';
    const minYear = Math.min(...years);
    const maxYear = Math.max(...years);
    return minYear === maxYear ? `${minYear}` : `${minYear}–${maxYear}`;
  });

  toggleArchive(): void {
    this.archiveExpanded.update((expanded) => !expanded);
  }

  formatProdNumber(index: number): string {
    return index.toString().padStart(2, '0');
  }

  private static readonly GITHUB_HOSTS = new Set(['github.com', 'www.github.com']);
  private static readonly YOUTUBE_HOSTS = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'youtu.be',
  ]);

  private getPlatformHost(url: string | null | undefined): 'github' | 'youtube' | null {
    if (!url) return null;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return null;
      }
      const hostname = parsed.hostname.toLowerCase();
      if (ProjectsComponent.GITHUB_HOSTS.has(hostname)) return 'github';
      if (ProjectsComponent.YOUTUBE_HOSTS.has(hostname)) return 'youtube';
      return null;
    } catch {
      return null;
    }
  }

  getProjectPlatform(project: Project): string {
    const host = this.getPlatformHost(project.url);
    if (host === 'github') return 'GITHUB';
    if (host === 'youtube') return 'YOUTUBE';
    return 'ARCHIVE';
  }

  getProjectCtaLabel(project: Project): string {
    if (project.ctaLabel) return project.ctaLabel;
    const host = this.getPlatformHost(project.url);
    if (host === 'github') return 'Explore on GitHub';
    if (host === 'youtube') return 'Watch on YouTube';
    return 'View Project';
  }

  getProjectSrContext(project: Project): string {
    return `: ${project.name}`;
  }

  getProjectArchiveLabel(project: Project): string {
    const base = project.ctaLabel || 'Academic Archive';
    return project.associatedWith ? `${base} · ${project.associatedWith}` : base;
  }
}
