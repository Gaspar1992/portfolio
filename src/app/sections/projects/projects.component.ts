import {
  Component,
  computed,
  type ElementRef,
  effect,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import {
  DateRangePipe,
  KeyboardNavigationService,
  type LinkedInProfile,
  normalizeSkillName,
  OverlayFocusDirective,
  ProfileService,
  SectionHighlightService,
  ViewModeService,
} from '@core';
import { SectionCopyLinkComponent } from '@layout';

type Project = LinkedInProfile['projects'][number];

@Component({
  selector: 'app-projects',
  imports: [DateRangePipe, OverlayFocusDirective, SectionCopyLinkComponent],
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
            <div class="projects-marquee" data-testid="projects-grid">
              <div
                class="reel-tablist"
                role="tablist"
                aria-label="Featured productions"
                data-testid="projects-tablist">
                @for (project of featuredProjects(); track project.id; let i = $index) {
                  <button
                    #projectTab
                    type="button"
                    role="tab"
                    class="reel-tab"
                    [class.active]="activeTabIndex() === i"
                    [id]="'project-tab-' + project.id"
                    [attr.aria-selected]="activeTabIndex() === i"
                    [attr.aria-controls]="'project-panel-' + project.id"
                    [attr.tabindex]="activeTabIndex() === i ? 0 : -1"
                    (click)="selectTab(i)"
                    (keydown)="onTabKeydown($event, i)"
                    data-testid="project-tab">
                    {{ formatProdNumber(i + 1) }} · {{ project.name }}
                  </button>
                }
              </div>

              @if (activeFeaturedProject(); as project) {
                <article
                  class="card-deco project-card project-spotlight"
                  role="tabpanel"
                  [id]="'project-panel-' + project.id"
                  [class.is-highlighted]="isHighlighted(project.id)"
                  [attr.tabindex]="isHighlighted(project.id) ? -1 : null"
                  [attr.aria-labelledby]="'project-tab-' + project.id"
                  data-testid="project-card">
                  <div class="project-playbill" aria-hidden="true">
                    <span class="playbill-number">{{ project.badge ? project.badge + ' · ' : '' }}PROD. {{ formatProdNumber(activeTabIndex() + 1) }}</span>
                    <span class="playbill-platform">{{ project.category || getProjectPlatform(project) }}</span>
                  </div>

                  <div class="spotlight-body" [class.has-preview]="!!project.preview">
                    @if (project.preview) {
                      <div class="spotlight-media" data-testid="project-preview">
                        <button
                          type="button"
                          class="diagram-trigger"
                          aria-haspopup="dialog"
                          [attr.aria-label]="'Inspect architecture diagram for ' + project.name"
                          (click)="openLightbox(project, $event.currentTarget)"
                          data-testid="inspect-diagram-btn">
                          <img
                            [src]="getPreviewSrc(project.preview)"
                            [alt]="project.preview.alt"
                            [attr.width]="project.preview.width"
                            [attr.height]="project.preview.height"
                            loading="lazy"
                            decoding="async"
                            class="spotlight-diagram"
                            [class.diagram-auto-noir]="!project.preview.srcNoir" />
                          <span class="inspect-diagram-chip" aria-hidden="true">
                            <svg
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              stroke-width="1.8"
                              class="inspect-icon">
                              <circle cx="11" cy="11" r="7" />
                              <path d="M20 20l-3.5-3.5" />
                            </svg>
                            <span>Inspect Diagram</span>
                          </span>
                        </button>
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
                      } @else {
                        <div class="project-links" data-testid="project-links">
                          <button
                            type="button"
                            class="btn-deco"
                            (click)="navigateToContact()"
                            data-testid="project-discuss-btn">
                            <span>Discuss This Architecture<span class="sr-only">{{ getProjectSrContext(project) }}</span></span>
                          </button>
                        </div>
                      }
                    </div>
                  </div>
                </article>
              }
            </div>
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
                          <header class="archive-item-header">
                            <h3 [id]="'project-' + project.id" class="archive-item-title" data-testid="project-name">{{ project.name }}</h3>
                            @if (project.startDate) {
                              <span class="archive-date" data-testid="archive-project-date">
                                {{ project.startDate | dateRange: project.endDate : false }}
                              </span>
                            }
                          </header>

                          @if (project.description) {
                            <p class="archive-description" data-testid="archive-project-description">{{ project.description }}</p>
                          }

                          @if (project.technologies.length > 0) {
                            <ul
                              class="archive-tags"
                              role="list"
                              aria-label="Archived project technologies"
                              data-testid="archive-project-tags">
                              @for (tech of project.technologies.slice(0, 3); track tech) {
                                <li class="archive-tag">{{ tech }}</li>
                              }
                            </ul>
                          }

                          <div class="archive-footer">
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
                          </div>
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

      <dialog
        #diagramLightbox
        class="diagram-lightbox"
        aria-labelledby="diagram-lightbox-title"
        aria-describedby="diagram-lightbox-caption"
        data-testid="diagram-lightbox"
        [appOverlayFocus]="isLightboxOpen"
        [overlayTrigger]="lightboxTrigger()"
        [overlayInitialFocus]="lightboxCloseBtn"
        (overlayEscape)="closeLightbox()"
        (cancel)="onLightboxCancel($event)"
        (close)="onLightboxClose()"
        (click)="onLightboxBackdropClick($event)"
        (keydown)="onLightboxKeydown($event)">
        <div class="lightbox-frame">
          <header class="lightbox-header">
            <div class="lightbox-heading">
              <span class="lightbox-kicker">Architecture Diagram</span>
              <h3 id="diagram-lightbox-title" class="lightbox-title">
                {{ lightboxProject()?.name ?? 'Project Architecture' }}
              </h3>
            </div>
            <button
              #lightboxCloseBtn
              type="button"
              class="lightbox-close"
              (click)="closeLightbox()"
              aria-label="Close diagram lightbox"
              data-testid="diagram-lightbox-close">
              Close ×
            </button>
          </header>

          @if (lightboxProject(); as modalProject) {
            @if (modalProject.preview) {
              <div class="lightbox-media">
                <img
                  [src]="getPreviewSrc(modalProject.preview)"
                  [alt]="modalProject.preview.alt"
                  [attr.width]="modalProject.preview.width"
                  [attr.height]="modalProject.preview.height"
                  class="lightbox-diagram"
                  [class.diagram-auto-noir]="!modalProject.preview.srcNoir"
                  data-testid="diagram-lightbox-image" />
              </div>
              <p id="diagram-lightbox-caption" class="lightbox-caption">
                {{ modalProject.preview.alt }}
              </p>
            }
          }
        </div>
      </dialog>
    </section>
  `,
  styles: [
    `
    :host {
      --gold-border: color-mix(in srgb, var(--color-gold), transparent 35%);
      --gold-line: color-mix(in srgb, var(--color-gold), transparent 60%);
    }

    .projects-marquee, .project-card, .spotlight-content, .lightbox-heading {
      display: flex;
      flex-direction: column;
    }

    .projects-marquee { gap: 1.1rem; }
    .spotlight-content, .archive-list-item, .archive-item { min-width: 0; }

    .reel-tablist {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      border: 1px solid var(--gold-border);
      background: var(--color-cream-light);
    }

    .reel-tab, .project-playbill, .playbill-platform, .inspect-diagram-chip, .project-type,
    .narrative-label, .archive-toggle, .archive-date, .archive-tag,
    .archive-link, .archive-badge, .lightbox-kicker, .lightbox-close {
      font-family: var(--font-display);
      text-transform: uppercase;
    }

    .reel-tab {
      appearance: none;
      border: 0;
      border-bottom: 2px solid transparent;
      background: var(--color-cream-light);
      color: var(--ink-primary);
      padding: 0.85rem 0.75rem;
      font-size: 0.68rem;
      font-weight: 600;
      line-height: 1.35;
      letter-spacing: 0.14em;
      text-align: center;
      cursor: pointer;
      transition: background-color var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast);
      &:hover { background: var(--surface-subtle); }
      &.active {
        background: var(--surface-inverse);
        color: var(--color-on-dark);
        border-bottom-color: var(--color-gold);
      }
    }

    .reel-tab + .reel-tab { border-left: 1px solid var(--gold-border); }

    .project-playbill {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      padding-bottom: 0.75rem;
      margin-bottom: 1.5rem;
      border-bottom: 1px solid var(--gold-line);
      font-size: 0.72rem;
      font-weight: 700;
      line-height: 1;
      letter-spacing: 0.2em;
    }

    .playbill-number, .playbill-platform, .narrative-label,
    .archive-date, .archive-link, .lightbox-kicker { color: var(--color-gold-text); }

    .playbill-platform {
      border: 1px solid var(--gold-border);
      background: var(--color-cream-light);
      padding: 0.25rem 0.65rem;
      font-size: 0.64rem;
      font-weight: 500;
      letter-spacing: 0.16em;
    }

    .spotlight-body { display: grid; grid-template-columns: 1fr; gap: 2rem; align-items: start; }
    .spotlight-body.has-preview { grid-template-columns: minmax(240px, 5fr) minmax(0, 7fr); }

    .spotlight-media {
      border: 1px solid var(--gold-border);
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
      background: transparent;
      color: var(--ink-primary);
      cursor: zoom-in;
      &:hover .inspect-diagram-chip, &:focus-visible .inspect-diagram-chip {
        background: var(--surface-inverse);
        color: var(--color-on-dark);
      }
    }

    .spotlight-diagram { display: block; width: 100%; height: auto; }

    .inspect-diagram-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.35rem 0.7rem;
      border: 1px solid var(--color-gold);
      background: var(--color-cream-light);
      color: var(--ink-primary);
      font-size: 0.62rem;
      font-weight: 600;
      letter-spacing: 0.16em;
      transition: background-color var(--transition-fast), color var(--transition-fast);
    }

    .inspect-icon { width: 0.8rem; height: 0.8rem; flex-shrink: 0; }

    .project-header {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      margin-bottom: 1.25rem;
      gap: 0.55rem;
    }

    .project-header h3 { margin-bottom: 0; font-size: clamp(1.35rem, 2.4vw, 1.85rem); letter-spacing: 0.14em; }

    .project-type {
      font-size: 0.68rem;
      letter-spacing: 0.18em;
      padding: 0.25rem 0.7rem;
      background: var(--color-black);
      color: var(--color-on-dark);
      border: 1px solid transparent;
    }

    .project-narrative { display: flex; flex-direction: column; gap: 0.85rem; margin-bottom: 1.25rem; }
    .project-narrative p, .project-description { margin-bottom: 0; line-height: 1.65; color: var(--ink-primary); }
    .narrative-label { font-size: 0.78rem; letter-spacing: 0.12em; }

    .project-tags, .archive-tags {
      list-style: none;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
    }

    .project-tags { margin: 0 0 1.25rem; gap: 0.45rem; }
    .project-links { margin-top: 0.25rem; }

    .projects-archive { margin-top: 1.5rem; border: 1px solid var(--gold-border); background: var(--surface-card); }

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
      font-size: 0.76rem;
      font-weight: 600;
      letter-spacing: 0.16em;
      text-align: left;
    }

    .archive-chevron {
      width: 1rem;
      height: 1rem;
      flex-shrink: 0;
      transition: transform 0.25s ease;
      &.expanded { transform: rotate(180deg); }
    }

    .archive-panel { border-top: 1px solid var(--gold-line); padding: 1.1rem 1.35rem; }

    .archive-grid {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1.15rem;
    }

    .archive-item { display: flex; flex-direction: column; gap: 0.6rem; height: 100%; }
    .archive-list-item + .archive-list-item { border-left: 1px solid var(--gold-line); padding-left: 1.15rem; }

    .archive-item-header {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 0.35rem 0.65rem;
    }

    .archive-item-title { margin-bottom: 0; font-size: 0.8rem; letter-spacing: 0.12em; line-height: 1.35; }
    .archive-date { font-size: 0.62rem; font-weight: 600; letter-spacing: 0.12em; white-space: nowrap; }

    .archive-description {
      margin: 0;
      font-size: 0.82rem;
      line-height: 1.5;
      color: var(--ink-secondary);
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .archive-tags { margin: 0; gap: 0.35rem; }

    .archive-tag {
      border: 1px solid var(--gold-border);
      background: var(--color-cream-light);
      color: var(--ink-primary);
      padding: 0.15rem 0.45rem;
      font-size: 0.58rem;
      font-weight: 600;
      letter-spacing: 0.1em;
    }

    .archive-footer { margin-top: auto; padding-top: 0.2rem; }

    .archive-link {
      font-size: 0.64rem;
      font-weight: 600;
      letter-spacing: 0.14em;
      border-bottom: 1px solid transparent;
      white-space: nowrap;
      &:hover, &:focus-visible { border-bottom-color: var(--color-gold); }
    }

    .archive-badge { font-size: 0.62rem; letter-spacing: 0.11em; color: var(--color-text-muted); }

    .diagram-lightbox {
      margin: auto;
      padding: 0;
      border: 2px solid var(--color-gold);
      background: var(--surface-card);
      color: var(--ink-primary);
      width: min(92vw, 760px);
      max-height: 92vh;
      overflow-y: auto;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
      &::backdrop { background: rgba(10, 10, 12, 0.78); backdrop-filter: blur(4px); }
    }

    .lightbox-frame { padding: 1.25rem 1.4rem 1.4rem; display: flex; flex-direction: column; gap: 1rem; }

    .lightbox-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding-bottom: 0.85rem;
      border-bottom: 1px solid var(--gold-line);
    }

    .lightbox-heading { gap: 0.2rem; }
    .lightbox-kicker { font-size: 0.64rem; font-weight: 600; letter-spacing: 0.18em; }
    .lightbox-title { margin: 0; font-size: clamp(1rem, 2vw, 1.3rem); letter-spacing: 0.14em; text-transform: uppercase; }

    .lightbox-close {
      border: 1px solid var(--color-gold);
      background: var(--color-cream-light);
      color: var(--ink-primary);
      padding: 0.4rem 0.8rem;
      font-size: 0.68rem;
      font-weight: 600;
      letter-spacing: 0.16em;
      cursor: pointer;
      flex-shrink: 0;
      transition: background-color var(--transition-fast), color var(--transition-fast);
      &:hover, &:focus-visible { background: var(--surface-inverse); color: var(--color-on-dark); }
    }

    .lightbox-media {
      display: flex;
      justify-content: center;
      padding: 0.75rem;
      border: 1px solid var(--gold-border);
      background: var(--surface-subtle);
    }

    .lightbox-diagram { display: block; width: auto; max-width: 100%; max-height: 68vh; height: auto; }
    .lightbox-caption { margin: 0; font-size: 0.85rem; line-height: 1.5; color: var(--ink-secondary); text-align: center; }

    @container section-container (max-width: 640px) {
      .reel-tablist, .spotlight-body.has-preview, .archive-grid { grid-template-columns: 1fr; }
      .reel-tab { text-align: left; }
      .reel-tab + .reel-tab { border-left: 0; border-top: 1px solid var(--gold-border); }
      .spotlight-media { max-width: 420px; margin-inline: auto; }
      .archive-grid { gap: 0.9rem; }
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
export class ProjectsComponent {
  private readonly highlightService = inject(SectionHighlightService);
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly viewModeService = inject(ViewModeService);
  profile = inject(ProfileService).profile;

  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('projectTab');
  private readonly diagramLightbox = viewChild<ElementRef<HTMLDialogElement>>('diagramLightbox');

  readonly archiveExpanded = signal(false);
  readonly selectedTabIndex = signal(0);
  readonly lightboxProject = signal<Project | null>(null);
  readonly lightboxTrigger = signal<HTMLElement | null>(null);
  readonly isLightboxOpen = computed(() => this.lightboxProject() !== null);

  constructor() {
    effect(() => {
      const highlighted = this.highlightService.highlightedProjectIds();
      if (highlighted.size === 0) return;

      const featuredIndex = this.featuredProjects().findIndex((project) =>
        highlighted.has(project.id)
      );
      if (featuredIndex !== -1 && this.selectedTabIndex() !== featuredIndex) {
        this.selectedTabIndex.set(featuredIndex);
      }

      const hasArchivedMatch = this.archivedProjects().some((project) =>
        highlighted.has(project.id)
      );
      if (hasArchivedMatch && !this.archiveExpanded()) {
        this.archiveExpanded.set(true);
      }
    });

    effect(() => {
      const dialog = this.diagramLightbox()?.nativeElement;
      if (!dialog) {
        return;
      }

      if (this.isLightboxOpen()) {
        if (!dialog.open && typeof dialog.showModal === 'function') {
          dialog.showModal();
        }
      } else if (dialog.open && typeof dialog.close === 'function') {
        dialog.close();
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

  readonly activeTabIndex = computed<number>(() => {
    const count = this.featuredProjects().length;
    if (count === 0) return 0;
    return Math.min(this.selectedTabIndex(), count - 1);
  });

  readonly activeFeaturedProject = computed<Project | null>(
    () => this.featuredProjects()[this.activeTabIndex()] ?? null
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

  selectTab(index: number, focusTab = false): void {
    const count = this.featuredProjects().length;
    if (count === 0) return;

    const nextIndex = ((index % count) + count) % count;
    this.selectedTabIndex.set(nextIndex);

    if (focusTab) {
      queueMicrotask(() => {
        this.tabButtons()[nextIndex]?.nativeElement.focus();
      });
    }
  }

  onTabKeydown(event: KeyboardEvent, index: number): void {
    const count = this.featuredProjects().length;
    if (count === 0) return;

    let targetIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      targetIndex = (index + 1) % count;
    } else if (event.key === 'ArrowLeft') {
      targetIndex = (index - 1 + count) % count;
    } else if (event.key === 'Home') {
      targetIndex = 0;
    } else if (event.key === 'End') {
      targetIndex = count - 1;
    }

    if (targetIndex !== null) {
      event.preventDefault();
      event.stopPropagation();
      this.selectTab(targetIndex, true);
    }
  }

  openLightbox(project: Project, trigger: EventTarget | null): void {
    if (!project.preview) return;
    this.lightboxTrigger.set(trigger instanceof HTMLElement ? trigger : null);
    this.lightboxProject.set(project);
  }

  closeLightbox(): void {
    this.lightboxProject.set(null);
  }

  onLightboxCancel(event: Event): void {
    event.preventDefault();
    this.closeLightbox();
  }

  onLightboxClose(): void {
    if (this.isLightboxOpen()) {
      this.closeLightbox();
    }
  }

  onLightboxBackdropClick(event: MouseEvent): void {
    const dialog = this.diagramLightbox()?.nativeElement;
    if (dialog && event.target === dialog) {
      this.closeLightbox();
    }
  }

  onLightboxKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' && event.key !== 'Tab') {
      event.stopPropagation();
    }
  }

  toggleArchive(): void {
    this.archiveExpanded.update((expanded) => !expanded);
  }

  navigateToContact(): void {
    this.keyboardNav.navigateToSectionById('contact');
  }

  formatProdNumber(index: number): string {
    return index.toString().padStart(2, '0');
  }

  getPreviewSrc(preview: NonNullable<Project['preview']>): string {
    return this.viewModeService.isNoir() ? (preview.srcNoir ?? preview.src) : preview.src;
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
