import {
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  effect,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
import {
  ContactContextService,
  DateRangePipe,
  KeyboardNavigationService,
  type LinkedInProfile,
  LocaleService,
  normalizeSkillName,
  type ProfileProjectDecision,
  type ProfileProjectLayer,
  ProfileService,
  resolveSkillEvidenceKeys,
  SectionHighlightService,
  ViewModeService,
} from '@core';
import { SectionCopyLinkComponent } from '@layout';
import { DisclosurePanelComponent, ModalDialogComponent } from '@shared/ui';
import { ProjectAdrPanelComponent } from './project-adr-panel.component';
import { type BlueprintVariant, ProjectBlueprintComponent } from './project-blueprint.component';

type Project = LinkedInProfile['projects'][number];

@Component({
  selector: 'app-projects',
  imports: [
    DateRangePipe,
    DisclosurePanelComponent,
    ModalDialogComponent,
    ProjectAdrPanelComponent,
    ProjectBlueprintComponent,
    SectionCopyLinkComponent,
  ],
  template: `
    <section
      class="section-transition projects-section"
      id="projects"
      aria-labelledby="projects-title"
      role="region"
      data-testid="projects-section">
      <div class="container">
        <div class="section-heading-row">
          <h2 class="text-center" id="projects-title">{{ copy().projects.title }}</h2>
          <app-section-copy-link
            sectionId="projects"
            [sectionLabel]="copy().projects.title" />
        </div>

        <div class="divider-deco mb-6" aria-hidden="true">
          <div class="divider-icon">
            <span aria-hidden="true">❖</span>
          </div>
        </div>

        @if (sortedProjects().length === 0) {
          <p class="text-center" role="status" data-testid="projects-empty">{{ copy().projects.emptyMessage }}</p>
        } @else {
          @if (featuredProjects().length > 0) {
            <div class="projects-marquee" data-testid="projects-grid">
              <div
                class="reel-tablist"
                role="tablist"
                [attr.aria-label]="copy().projects.tablistAriaLabel"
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
                    <span class="playbill-number">{{ project.badge ? project.badge + ' · ' : '' }}{{ copy().projects.prodPrefix }} {{ formatProdNumber(activeTabIndex() + 1) }}</span>
                    <span class="playbill-platform">{{ project.category || getProjectPlatform(project) }}</span>
                  </div>

                  <div class="spotlight-body" [class.has-preview]="hasVisualDiagram(project)">
                    @if (hasInteractiveBlueprint(project)) {
                      <div class="spotlight-media spotlight-media--blueprint" data-testid="project-preview">
                        <app-project-blueprint
                          [projectName]="project.name"
                          [subtitle]="project.blueprintSubtitle ?? 'Architecture Blueprint'"
                          [variant]="getBlueprintVariant(project)"
                          [layers]="project.layers ?? []"
                          [activeLayerId]="getActiveLayer(project)?.id ?? null"
                          (layerSelected)="selectLayer(project.id, $event)"
                          (expandRequested)="openLightbox(project, $event)" />
                      </div>
                    } @else if (project.preview) {
                      <div class="spotlight-media" data-testid="project-preview">
                        <button
                          type="button"
                          class="diagram-trigger"
                          aria-haspopup="dialog"
                          [attr.aria-label]="copy().projects.inspectDiagramAriaPrefix + project.name"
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
                            <span>{{ copy().projects.inspectDiagram }}</span>
                          </span>
                        </button>
                      </div>
                    }

                    <div class="spotlight-content">
                      <header class="project-header">
                        <div class="project-title-row">
                          <h3 [id]="'project-' + project.id" data-testid="project-name">{{ project.name }}</h3>
                          @if (project.slug) {
                            <app-section-copy-link
                              [sectionId]="'projects/' + project.slug"
                              [sectionLabel]="project.name"
                              buttonTestId="project-copy-link" />
                          }
                        </div>
                        <span class="project-type" data-testid="project-date">{{ project.startDate | dateRange: project.endDate : false }}</span>
                      </header>

                      @if (project.narrative) {
                        <div class="project-narrative" data-testid="project-narrative">
                          <p><strong class="narrative-label">{{ copy().projects.challengeLabel }}</strong> {{ project.narrative.challenge }}</p>
                          <p><strong class="narrative-label">{{ copy().projects.architectureLabel }}</strong> {{ project.narrative.architecture }}</p>
                          <p><strong class="narrative-label">{{ copy().projects.impactLabel }}</strong> {{ project.narrative.impact }}</p>
                        </div>
                      } @else if (project.description) {
                        <p class="project-description" data-testid="project-description">{{ project.description }}</p>
                      }

                      @if (getActiveDecision(project); as activeAdr) {
                        <app-project-adr-panel
                          class="spotlight-adr"
                          [decision]="activeAdr"
                          [layer]="getActiveLayer(project)"
                          [artifacts]="project.artifacts ?? []"
                          panelTestId="project-adr-panel" />
                      }

                      @if (project.technologies.length > 0) {
                        <ul class="project-tags" role="list" [attr.aria-label]="copy().projects.technologiesAriaLabel" data-testid="project-tags">
                          @for (tech of project.technologies; track tech) {
                            @if (resolveProjectSkillTarget(project, tech); as targetSkill) {
                              <li class="project-tag-item">
                                <button
                                  type="button"
                                  class="tag-deco project-skill-btn"
                                  [class.is-skill-match]="isMatchingTechnology(project.id, tech)"
                                  [attr.aria-label]="getTechAriaLabel(tech, targetSkill)"
                                  (click)="selectTechnologySkill(targetSkill)"
                                  data-testid="project-skill-tag">
                                  <span class="tag-label">{{ tech }}</span>
                                  <span class="tag-arrow" aria-hidden="true">→</span>
                                </button>
                              </li>
                            } @else {
                              <li
                                class="tag-deco"
                                [class.is-skill-match]="isMatchingTechnology(project.id, tech)"
                                data-testid="project-static-tag">{{ tech }}</li>
                            }
                          }
                        </ul>
                      }

                      <div class="project-links" data-testid="project-links">
                        @if (project.url) {
                          <a
                            [href]="project.url"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="btn-deco"
                            data-testid="project-link">
                            <span>{{ getProjectCtaLabel(project) }}<span class="sr-only">{{ getProjectSrContext(project) }}</span></span>
                          </a>
                          @if (hasInteractiveBlueprint(project)) {
                            <button
                              type="button"
                              class="btn-deco btn-gold"
                              (click)="discussArchitecture(project)"
                              data-testid="project-discuss-btn">
                              <span>{{ copy().projects.discussArchitecture }}<span class="sr-only">{{ getProjectSrContext(project) }}</span></span>
                            </button>
                          }
                        } @else {
                          <button
                            type="button"
                            class="btn-deco btn-gold"
                            (click)="discussArchitecture(project)"
                            data-testid="project-discuss-btn">
                            <span>{{ copy().projects.discussArchitecture }}<span class="sr-only">{{ getProjectSrContext(project) }}</span></span>
                          </button>
                        }

                        @if (hasInteractiveBlueprint(project)) {
                          <button
                            type="button"
                            class="btn-deco btn-brief-copy"
                            (click)="copyProjectBrief(project)"
                            data-testid="project-copy-brief">
                            <span>{{ briefCopied() ? copy().projects.briefCopied : copy().projects.copyBrief }}</span>
                          </button>
                        }
                      </div>

                      <span
                        class="sr-only"
                        role="status"
                        aria-live="polite"
                        aria-atomic="true"
                        data-testid="project-brief-status">{{ briefStatusMessage() }}</span>
                    </div>
                  </div>
                </article>
              }
            </div>
          }

          @if (archivedProjects().length > 0) {
            <app-disclosure-panel
              class="projects-archive-disclosure"
              [label]="archiveToggleLabel()"
              toggleId="projects-archive-toggle"
              panelId="projects-archive-panel"
              containerTestId="projects-archive"
              toggleTestId="projects-archive-toggle"
              panelTestId="projects-archive-panel"
              [(expanded)]="archiveExpanded">
              <ul class="archive-grid" role="list" [attr.aria-label]="copy().projects.archiveGridAriaLabel">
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
                          [attr.aria-label]="copy().projects.archivedTechAriaLabel"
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
            </app-disclosure-panel>
          }
        }
      </div>

      <app-modal-dialog
        class="projects-diagram-modal"
        [class.projects-diagram-modal--wide]="isLightboxInteractive()"
        variant="centered"
        dialogTestId="diagram-lightbox"
        closeButtonTestId="diagram-lightbox-close"
        titleId="diagram-lightbox-title"
        [describedBy]="lightboxDescribedBy()"
        [kicker]="copy().projects.lightboxKicker"
        [title]="lightboxProject()?.name ?? copy().projects.lightboxFallbackTitle"
        [closeLabel]="copy().projects.lightboxCloseLabel"
        [open]="isLightboxOpen"
        [triggerElement]="lightboxTrigger()"
        (closed)="closeLightbox()">
        @if (lightboxProject(); as modalProject) {
          @if (hasInteractiveBlueprint(modalProject)) {
            <div class="lightbox-blueprint-layout" data-testid="diagram-lightbox-blueprint">
              <app-project-blueprint
                [projectName]="modalProject.name"
                [subtitle]="modalProject.blueprintSubtitle ?? 'Architecture Blueprint'"
                [variant]="getBlueprintVariant(modalProject)"
                [layers]="modalProject.layers ?? []"
                [activeLayerId]="getActiveLayer(modalProject)?.id ?? null"
                [expandable]="false"
                [expanded]="true"
                (layerSelected)="selectLayer(modalProject.id, $event)" />

              <div class="lightbox-adr-column">
                <app-project-adr-panel
                  [decision]="getActiveDecision(modalProject)"
                  [layer]="getActiveLayer(modalProject)"
                  [artifacts]="modalProject.artifacts ?? []"
                  [expanded]="true"
                  panelTestId="diagram-lightbox-adr" />

                <div class="lightbox-actions">
                  <button
                    type="button"
                    class="btn-deco btn-gold"
                    (click)="discussArchitectureFromLightbox(modalProject)"
                    data-testid="lightbox-discuss-btn">
                    <span>Discuss This Architecture</span>
                  </button>
                </div>
              </div>
            </div>
            <p id="diagram-lightbox-caption" class="lightbox-caption">
              Select any architectural layer with click or arrow keys to inspect its ADR decision, tradeoffs, and verifiable evidence.
            </p>
          } @else if (modalProject.preview) {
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
      </app-modal-dialog>
    </section>
  `,
  styles: [
    `
    :host {
      --gold-border: color-mix(in srgb, var(--color-gold), transparent 35%);
      --gold-line: color-mix(in srgb, var(--color-gold), transparent 60%);
    }

    .projects-marquee, .project-card, .spotlight-content {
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
    .narrative-label, .archive-date, .archive-tag,
    .archive-link, .archive-badge {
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
    .archive-date, .archive-link { color: var(--color-gold-text); }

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

    .spotlight-media--blueprint {
      border: 0;
      padding: 0;
      background: transparent;
      box-shadow: none;
    }

    .project-title-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.65rem;
    }

    .spotlight-adr {
      margin-bottom: 1.1rem;
    }

    .projects-diagram-modal--wide {
      --modal-max-width: 920px;
    }

    .lightbox-blueprint-layout {
      display: grid;
      grid-template-columns: minmax(280px, 5fr) minmax(0, 6fr);
      gap: 1.25rem;
      align-items: start;
    }

    .lightbox-adr-column {
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
    }

    .lightbox-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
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

    .project-tags { margin: 0 0 1.25rem; gap: 0.45rem; align-items: center; }

    .project-tag-item {
      display: inline-flex;
    }

    .project-skill-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      cursor: pointer;
      appearance: none;

      &:hover,
      &:focus-visible {
        background: var(--accent-gold-fill);
        color: var(--ink-on-accent);
        border-color: var(--accent-gold-strong);
      }

      &:focus-visible {
        outline: 2px solid var(--accent-gold-strong);
        outline-offset: 2px;
      }

      &:hover .tag-arrow,
      &:focus-visible .tag-arrow {
        transform: translateX(2px);
        opacity: 1;
      }
    }

    .project-skill-btn .tag-arrow {
      font-size: 0.72rem;
      line-height: 1;
      opacity: 0.72;
      transition:
        transform var(--transition-fast),
        opacity var(--transition-fast);
    }

    @media (prefers-reduced-motion: reduce) {
      .project-skill-btn,
      .project-skill-btn:hover,
      .project-skill-btn .tag-arrow,
      .project-skill-btn:hover .tag-arrow,
      .project-skill-btn:focus-visible .tag-arrow {
        transform: none;
        transition: none;
      }
    }
    .project-links {
      margin-top: 0.25rem;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }

    .projects-archive-disclosure { margin-top: 1.5rem; }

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

    .lightbox-media {
      display: flex;
      justify-content: center;
      padding: 0.75rem;
      border: 1px solid var(--gold-border);
      background: var(--surface-subtle);
    }

    .lightbox-diagram { display: block; width: auto; max-width: 100%; max-height: 68vh; height: auto; }
    .lightbox-caption { margin: 0; font-size: 0.85rem; line-height: 1.5; color: var(--ink-secondary); text-align: center; }

    @media (max-width: 760px) {
      .lightbox-blueprint-layout { grid-template-columns: 1fr; }
    }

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
  private readonly destroyRef = inject(DestroyRef);
  private readonly highlightService = inject(SectionHighlightService);
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly viewModeService = inject(ViewModeService);
  private readonly contactContextService = inject(ContactContextService);
  readonly copy = inject(LocaleService).copy;
  profile = inject(ProfileService).profile;

  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('projectTab');
  private briefResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private briefAnnounceTimerId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  readonly archiveExpanded = signal(false);
  readonly selectedTabIndex = signal(0);
  readonly selectedLayerByProject = signal<Record<string, string>>({});
  readonly lightboxProject = signal<Project | null>(null);
  readonly lightboxTrigger = signal<HTMLElement | null>(null);
  readonly isLightboxOpen = computed(() => this.lightboxProject() !== null);
  readonly isLightboxInteractive = computed(() => {
    const project = this.lightboxProject();
    return project ? this.hasInteractiveBlueprint(project) : false;
  });
  readonly lightboxDescribedBy = computed(() => {
    const project = this.lightboxProject();
    if (!project) return null;
    return project.preview || this.hasInteractiveBlueprint(project)
      ? 'diagram-lightbox-caption'
      : null;
  });
  readonly briefCopied = signal(false);
  readonly briefStatusMessage = signal('');

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.clearBriefTimers();
    });

    effect(() => {
      const subPath = this.keyboardNav.activeHashSubPath?.();
      if (!subPath) return;

      const normalized = subPath.toLowerCase();
      const matchedIndex = this.featuredProjects().findIndex(
        (project) => project.slug?.toLowerCase() === normalized
      );
      if (matchedIndex !== -1 && this.selectedTabIndex() !== matchedIndex) {
        this.selectedTabIndex.set(matchedIndex);
      }
    });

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
  }

  private readonly skillNameByKey = computed<Map<string, string>>(() => {
    const map = new Map<string, string>();
    for (const skill of this.profile()?.skills ?? []) {
      for (const key of resolveSkillEvidenceKeys(skill.name)) {
        if (!map.has(key)) {
          map.set(key, skill.name);
        }
      }
    }
    return map;
  });

  isHighlighted(projectId: string): boolean {
    return this.highlightService.highlightedProjectIds().has(projectId);
  }

  isMatchingTechnology(projectId: string, tech: string): boolean {
    const activeSkill = this.highlightService.activeSkillName();
    if (!activeSkill || !this.isHighlighted(projectId)) return false;
    return resolveSkillEvidenceKeys(tech).includes(normalizeSkillName(activeSkill));
  }

  resolveProjectSkillTarget(project: Project, tech: string): string | null {
    const skillMap = this.skillNameByKey();
    if (skillMap.size === 0) return null;

    const techKeys = resolveSkillEvidenceKeys(tech);
    for (const key of techKeys) {
      const matched = skillMap.get(key);
      if (matched) return matched;
    }

    const relatedSkills = project.relatedSkills ?? [];
    if (relatedSkills.length > 0 && techKeys.length > 0) {
      const techKeySet = new Set(techKeys);
      for (const related of relatedSkills) {
        const relatedKeys = resolveSkillEvidenceKeys(related);
        if (relatedKeys.some((key) => techKeySet.has(key))) {
          for (const key of relatedKeys) {
            const matched = skillMap.get(key);
            if (matched) return matched;
          }
        }
      }
    }

    return null;
  }

  getTechAriaLabel(tech: string, targetSkill: string): string {
    const t = this.copy().projects;
    const label =
      normalizeSkillName(tech) === normalizeSkillName(targetSkill)
        ? tech
        : `${tech} (${targetSkill})`;
    return `${t.viewSkillEvidenceAriaPrefix}${label}${t.viewSkillEvidenceAriaSuffix}`;
  }

  selectTechnologySkill(skillName: string): void {
    this.highlightService.selectSkillAndNavigate(skillName);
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

  readonly archiveToggleLabel = computed<string>(() => {
    const count = this.archivedProjects().length;
    const range = this.archiveYearRange();
    const t = this.copy().projects;
    const unit = count === 1 ? t.productionSingular : t.productionPlural;
    return `${t.archiveTitle}${range ? ` (${range})` : ''} · ${count} ${unit}`;
  });

  selectTab(index: number, focusTab = false): void {
    const featured = this.featuredProjects();
    const count = featured.length;
    if (count === 0) return;

    const nextIndex = ((index % count) + count) % count;
    this.selectedTabIndex.set(nextIndex);

    const selectedProject = featured[nextIndex];
    if (selectedProject?.slug) {
      this.keyboardNav.setSectionSubHash?.('projects', selectedProject.slug);
    }

    if (focusTab) {
      queueMicrotask(() => {
        this.tabButtons()[nextIndex]?.nativeElement.focus();
      });
    }
  }

  hasInteractiveBlueprint(project: Project): boolean {
    return Array.isArray(project.layers) && project.layers.length > 0;
  }

  hasVisualDiagram(project: Project): boolean {
    return this.hasInteractiveBlueprint(project) || Boolean(project.preview);
  }

  getBlueprintVariant(project: Project): BlueprintVariant {
    if (
      project.blueprintVariant === 'worker-sandbox' ||
      project.blueprintVariant === 'nx-monorepo' ||
      project.blueprintVariant === 'agentic-mcp'
    ) {
      return project.blueprintVariant;
    }
    return 'nx-monorepo';
  }

  getActiveLayer(project: Project): ProfileProjectLayer | null {
    const layers = project.layers;
    if (!layers || layers.length === 0) return null;

    const selectedId = this.selectedLayerByProject()[project.id];
    if (selectedId) {
      const matched = layers.find((layer) => layer.id === selectedId);
      if (matched) return matched;
    }

    if (project.defaultLayerId) {
      const defaultLayer = layers.find((layer) => layer.id === project.defaultLayerId);
      if (defaultLayer) return defaultLayer;
    }

    return layers[0] ?? null;
  }

  getActiveDecision(project: Project): ProfileProjectDecision | null {
    const decisions = project.decisions;
    if (!decisions || decisions.length === 0) return null;

    const activeLayer = this.getActiveLayer(project);
    if (activeLayer) {
      const matched = decisions.find(
        (decision) => decision.id === activeLayer.decisionId || decision.layerId === activeLayer.id
      );
      if (matched) return matched;
    }

    return decisions[0] ?? null;
  }

  selectLayer(projectId: string, layerId: string): void {
    this.selectedLayerByProject.update((current) => ({
      ...current,
      [projectId]: layerId,
    }));
  }

  buildArchitectureBrief(project: Project): string {
    const layer = this.getActiveLayer(project);
    const adr = this.getActiveDecision(project);
    const summary = project.narrative?.architecture || project.description || '';
    const parts = [project.name];
    if (adr) {
      parts.push(`${adr.code} (${adr.title})`);
    } else if (layer) {
      parts.push(`Layer ${layer.code} (${layer.title})`);
    }
    const header = parts.join(' — ');
    if (adr) {
      return `${header}: ${adr.decision} Tradeoff: ${adr.tradeoff}`;
    }
    return summary ? `${header}: ${summary}` : header;
  }

  async copyProjectBrief(project: Project): Promise<void> {
    const brief = this.buildArchitectureBrief(project);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(brief);
        if (this.isDestroyed) return;
        this.briefCopied.set(true);
        this.announceBriefStatus(`Architecture brief for ${project.name} copied to clipboard`);
      } catch {
        if (this.isDestroyed) return;
        this.briefCopied.set(false);
        this.announceBriefStatus(`Unable to copy architecture brief for ${project.name}`);
      }
      return;
    }

    this.briefCopied.set(false);
    this.announceBriefStatus(`Unable to copy architecture brief for ${project.name}`);
  }

  discussArchitecture(project: Project): void {
    const layer = this.getActiveLayer(project);
    const adr = this.getActiveDecision(project);
    this.contactContextService.setContext({
      projectId: project.id,
      projectSlug: project.slug ?? null,
      projectName: project.name,
      projectCategory: project.category ?? null,
      layerCode: layer?.code ?? null,
      layerTitle: layer?.title ?? null,
      adrCode: adr?.code ?? null,
      adrTitle: adr?.title ?? null,
      briefText: this.buildArchitectureBrief(project),
    });
    this.navigateToContact();
  }

  discussArchitectureFromLightbox(project: Project): void {
    this.closeLightbox();
    this.discussArchitecture(project);
  }

  private announceBriefStatus(message: string): void {
    this.clearBriefTimers();
    if (this.briefStatusMessage() === message) {
      this.briefStatusMessage.set('');
      this.briefAnnounceTimerId = setTimeout(() => {
        this.briefAnnounceTimerId = null;
        this.briefStatusMessage.set(message);
      }, 0);
    } else {
      this.briefStatusMessage.set(message);
    }

    this.briefResetTimerId = setTimeout(() => {
      this.briefResetTimerId = null;
      this.briefCopied.set(false);
      this.briefStatusMessage.set('');
    }, 2000);
  }

  private clearBriefTimers(): void {
    if (this.briefAnnounceTimerId !== null) {
      clearTimeout(this.briefAnnounceTimerId);
      this.briefAnnounceTimerId = null;
    }
    if (this.briefResetTimerId !== null) {
      clearTimeout(this.briefResetTimerId);
      this.briefResetTimerId = null;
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
    if (!this.hasVisualDiagram(project)) return;
    this.lightboxTrigger.set(trigger instanceof HTMLElement ? trigger : null);
    this.lightboxProject.set(project);
  }

  closeLightbox(): void {
    this.lightboxProject.set(null);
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
    return this.copy().projects.archivePlatform;
  }

  getProjectCtaLabel(project: Project): string {
    if (project.ctaLabel) return project.ctaLabel;
    const host = this.getPlatformHost(project.url);
    const t = this.copy().projects;
    if (host === 'github') return t.exploreGithub;
    if (host === 'youtube') return t.watchYoutube;
    return t.viewProject;
  }

  getProjectSrContext(project: Project): string {
    return `: ${project.name}`;
  }

  getProjectArchiveLabel(project: Project): string {
    const base = project.ctaLabel || this.copy().projects.academicArchive;
    return project.associatedWith ? `${base} · ${project.associatedWith}` : base;
  }
}
