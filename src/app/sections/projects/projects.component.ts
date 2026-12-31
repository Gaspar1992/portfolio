import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  type ElementRef,
  effect,
  Injector,
  inject,
  input,
  signal,
  untracked,
  viewChildren,
} from '@angular/core';
import {
  type HashParamInput,
  type HistoryMode,
  KeyboardNavigationService,
  LocaleService,
  PrintLifecycleService,
  type ProfileProjectDecision,
  type ProfileProjectLayer,
  ProfileService,
  resolveProjectSlug,
  ViewModeService,
  WebMcpInspectorService,
} from '@core';
import { DateRangePipe } from '@core/pipes/date-range.pipe';
import { ContactContextService } from '@core/services/contact-context.service';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import {
  formatArchitectureBrief,
  resolveProjectDecision,
  resolveProjectLayer,
} from '@core/utils/architecture-brief';
import {
  formatSkillDisplayLabel,
  normalizeSkillName,
  resolveSkillEvidenceKeys,
} from '@core/utils/profile-curation.mjs';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';
import { DisclosurePanelComponent } from '@shared/ui/disclosure-panel/disclosure-panel.component';
import {
  SectionAsyncStateComponent,
  type SectionAsyncStateMode,
} from '@shared/ui/section-async-state/section-async-state.component';
import { ProjectAdrPanelComponent } from './project-adr-panel.component';
import { ProjectArchiveGridComponent } from './project-archive-grid.component';
import { ProjectArtifactsDossierComponent } from './project-artifacts-dossier.component';
import {
  type BlueprintNodeSelection,
  type BlueprintVariant,
  ProjectBlueprintComponent,
} from './project-blueprint.component';
import { ProjectDiagramTriggerComponent } from './project-diagram-trigger.component';
import { ProjectLightboxModalComponent } from './project-lightbox-modal.component';
import {
  getProjectPlatformHost,
  type PortfolioProject,
  getProjectCtaLabel as resolveProjectCtaLabel,
  getProjectSrContext as resolveProjectSrContext,
} from './project-link-helpers';

type Project = PortfolioProject;

const EMPTY_HASH_PARAMS: Readonly<Record<string, string>> = Object.freeze({});
const EMPTY_LAYERS: readonly ProfileProjectLayer[] = Object.freeze([]);
const EMPTY_DECISIONS: readonly ProfileProjectDecision[] = Object.freeze([]);
const EMPTY_ARTIFACTS: Readonly<NonNullable<Project['artifacts']>> = Object.freeze([]);

interface ProjectTechMetadata {
  readonly tech: string;
  readonly targetSkill: string | null;
  readonly evidenceKeys: readonly string[];
}

interface ProjectBlueprintViewState {
  readonly hasInteractiveBlueprint: boolean;
  readonly blueprintVariant: BlueprintVariant;
  readonly activeLayer: ProfileProjectLayer | null;
  readonly activeDecision: ProfileProjectDecision | null;
  readonly activeNode: BlueprintNodeSelection | null;
  readonly hashParams: Readonly<Record<string, string>>;
  readonly copyLabel: string;
}

interface ProjectTechnologyViewModel {
  readonly tech: string;
  readonly label: string;
  readonly targetSkill: string | null;
  readonly isInteractive: boolean;
  readonly isMatch: boolean;
  readonly ariaLabel: string;
}

interface FeaturedProjectTabViewModel {
  readonly project: Project;
  readonly index: number;
  readonly prodNumber: string;
  readonly isActive: boolean;
}

interface FeaturedProjectViewModel {
  readonly project: Project;
  readonly index: number;
  readonly prodNumber: string;
  readonly isHighlighted: boolean;
  readonly platform: string;
  readonly hasInteractiveBlueprint: boolean;
  readonly isWebMcpShowcase: boolean;
  readonly hasVisualDiagram: boolean;
  readonly blueprintVariant: BlueprintVariant;
  readonly layers: readonly ProfileProjectLayer[];
  readonly decisions: readonly ProfileProjectDecision[];
  readonly artifacts: Readonly<NonNullable<Project['artifacts']>>;
  readonly activeLayer: ProfileProjectLayer | null;
  readonly activeLayerId: string | null;
  readonly activeDecision: ProfileProjectDecision | null;
  readonly activeNode: BlueprintNodeSelection | null;
  readonly copySectionId: string | null;
  readonly hashParams: Readonly<Record<string, string>>;
  readonly copyLabel: string;
  readonly previewSrc: string;
  readonly ctaLabel: string;
  readonly srContext: string;
  readonly technologies: readonly ProjectTechnologyViewModel[];
}

@Component({
  selector: 'app-projects',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DateRangePipe,
    DisclosurePanelComponent,
    ProjectAdrPanelComponent,
    ProjectArchiveGridComponent,
    ProjectArtifactsDossierComponent,
    ProjectBlueprintComponent,
    ProjectDiagramTriggerComponent,
    ProjectLightboxModalComponent,
    SectionAsyncStateComponent,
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

        <app-section-async-state
          [mode]="asyncStateMode()"
          [sectionTitle]="copy().projects.title"
          [retrying]="isLoading()"
          variant="tall"
          focusTargetId="projects-title"
          (retry)="retryLoad()"
        />

        @if (profile() !== null) {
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
                @for (tab of featuredTabViewModels(); track tab.project.id) {
                  <button
                    #projectTab
                    type="button"
                    role="tab"
                    class="reel-tab"
                    [class.active]="tab.isActive"
                    [id]="'project-tab-' + tab.project.id"
                    [attr.aria-selected]="tab.isActive"
                    [attr.aria-controls]="tab.isActive ? 'project-panel-' + tab.project.id : null"
                    [attr.tabindex]="tab.isActive ? 0 : -1"
                    (click)="selectTab(tab.index)"
                    (keydown)="onTabKeydown($event, tab.index)"
                    data-testid="project-tab">
                    {{ tab.prodNumber }} · {{ tab.project.name }}
                  </button>
                }
              </div>

              @for (entry of visibleFeaturedProjectViewModels(); track entry.project.id) {
                @let project = entry.project;
                <article
                  class="card-deco project-card project-spotlight"
                  [attr.role]="isPrinting() ? null : 'tabpanel'"
                  [id]="'project-panel-' + project.id"
                  [class.is-highlighted]="entry.isHighlighted"
                  [attr.tabindex]="entry.isHighlighted ? -1 : null"
                  [attr.aria-labelledby]="isPrinting() ? 'project-' + project.id : 'project-tab-' + project.id"
                  data-testid="project-card">
                  <div class="project-playbill" aria-hidden="true">
                    <span class="playbill-number">{{ project.badge ? project.badge + ' · ' : '' }}{{ copy().projects.prodPrefix }} {{ entry.prodNumber }}</span>
                    <span class="playbill-platform">{{ entry.platform }}</span>
                  </div>

                  <div class="spotlight-body" [class.has-preview]="entry.hasVisualDiagram">
                    <header class="project-header">
                      <div class="project-title-row">
                        <h3 [id]="'project-' + project.id" data-testid="project-name">{{ project.name }}</h3>
                        @if (project.slug) {
                          <app-section-copy-link
                            [sectionId]="'projects/' + project.slug"
                            [hashParams]="entry.hashParams"
                            [sectionLabel]="entry.copyLabel"
                            buttonTestId="project-copy-link" />
                        }
                      </div>
                      <span class="project-type" data-testid="project-date">{{ project.startDate | dateRange: project.endDate : false }}</span>
                    </header>

                    @if (entry.hasInteractiveBlueprint) {
                      <div class="spotlight-media spotlight-media--blueprint" data-testid="project-preview">
                        <app-project-blueprint
                          [projectName]="project.name"
                          [subtitle]="project.blueprintSubtitle ?? copy().projects.blueprintFallbackSubtitle"
                          [variant]="entry.blueprintVariant"
                          [layers]="entry.layers"
                          [activeLayerId]="entry.activeLayerId"
                          [activeNode]="entry.activeNode"
                          (layerSelected)="selectLayer(project.id, $event)"
                          (nodeSelected)="selectNode(project.id, $event)"
                          (expandRequested)="openLightbox(project, $event)" />

                        <app-project-artifacts-dossier
                          [projectId]="project.id"
                          [artifacts]="entry.artifacts" />
                      </div>
                    } @else if (project.preview) {
                      <app-project-diagram-trigger
                        [src]="entry.previewSrc"
                        [alt]="project.preview.alt"
                        [width]="project.preview.width"
                        [height]="project.preview.height"
                        [ariaLabel]="copy().projects.inspectDiagramAriaPrefix + project.name"
                        [autoNoir]="!project.preview.srcNoir"
                        (inspect)="openLightbox(project, $event)" />
                    }

                    <div class="spotlight-content">
                      @if (project.narrative) {
                        <div class="project-narrative" data-testid="project-narrative">
                          <p><strong class="narrative-label">{{ copy().projects.challengeLabel }}</strong> {{ project.narrative.challenge }}</p>
                          <p><strong class="narrative-label">{{ copy().projects.architectureLabel }}</strong> {{ project.narrative.architecture }}</p>
                          <p><strong class="narrative-label">{{ copy().projects.impactLabel }}</strong> {{ project.narrative.impact }}</p>
                        </div>
                      } @else if (project.description) {
                        <p class="project-description" data-testid="project-description">{{ project.description }}</p>
                      }

                      @if (entry.activeDecision; as activeAdr) {
                        <app-project-adr-panel
                          class="spotlight-adr"
                          [decision]="activeAdr"
                          [decisions]="entry.decisions"
                          [layer]="entry.activeLayer"
                          [artifacts]="entry.artifacts"
                          [copySectionId]="entry.copySectionId"
                          [copyHashParams]="entry.hashParams"
                          [copyLabel]="entry.copyLabel"
                          copyButtonTestId="project-adr-copy-link"
                          panelTestId="project-adr-panel"
                          (decisionSelected)="selectDecision(project.id, $event)" />
                      }

                      @if (entry.technologies.length > 0) {
                        <ul class="project-tags deco-list" role="list" [attr.aria-label]="copy().projects.technologiesAriaLabel" data-testid="project-tags">
                          @for (techItem of entry.technologies; track techItem.tech) {
                            @if (techItem.isInteractive && techItem.targetSkill) {
                              <li class="project-tag-item">
                                <button
                                  type="button"
                                  class="tag-deco project-skill-btn deco-skill-btn"
                                  [class.is-skill-match]="techItem.isMatch"
                                  [attr.aria-label]="techItem.ariaLabel"
                                  (click)="selectTechnologySkill(techItem.targetSkill)"
                                  data-testid="project-skill-tag">
                                  <span class="tag-label">{{ techItem.label }}</span>
                                  <span class="tag-arrow" aria-hidden="true">→</span>
                                </button>
                              </li>
                            } @else {
                              <li
                                class="tag-deco"
                                [class.is-skill-match]="techItem.isMatch"
                                data-testid="project-static-tag">{{ techItem.label }}</li>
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
                            <span>{{ entry.ctaLabel }}<span class="sr-only">{{ entry.srContext }}</span></span>
                          </a>
                          @if (entry.hasInteractiveBlueprint) {
                            <button
                              type="button"
                              class="btn-deco btn-gold"
                              (click)="discussArchitecture(project)"
                              data-testid="project-discuss-btn">
                              <span>{{ copy().projects.discussArchitecture }}<span class="sr-only">{{ entry.srContext }}</span></span>
                            </button>
                          }
                        } @else {
                          <button
                            type="button"
                            class="btn-deco btn-gold"
                            (click)="discussArchitecture(project)"
                            data-testid="project-discuss-btn">
                            <span>{{ copy().projects.discussArchitecture }}<span class="sr-only">{{ entry.srContext }}</span></span>
                          </button>
                        }

                        @if (entry.hasInteractiveBlueprint) {
                          <button
                            type="button"
                            class="btn-deco btn-brief-copy"
                            (click)="copyProjectBrief(project)"
                            data-testid="project-copy-brief">
                            <span>{{ briefCopied() ? copy().projects.briefCopied : copy().projects.copyBrief }}</span>
                          </button>
                        }

                        @if (entry.isWebMcpShowcase) {
                          <button
                            type="button"
                            class="btn-deco"
                            aria-haspopup="dialog"
                            [attr.aria-controls]="webMcpInspector.isOpen() ? 'webmcp-inspector-dialog' : null"
                            (click)="openWebMcpInspector($event)"
                            data-testid="project-inspect-webmcp-btn">
                            <span>{{ copy().projects.inspectWebMcp }}</span>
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
              [subtitle]="copy().projects.archiveSubtitle"
              toggleId="projects-archive-toggle"
              panelId="projects-archive-panel"
              containerTestId="projects-archive"
              toggleTestId="projects-archive-toggle"
              panelTestId="projects-archive-panel"
              [expanded]="isArchivePanelExpanded()"
              (expandedChange)="archiveExpanded.set($event)">
              <h3 class="projects-archive-print-heading">{{ archiveToggleLabel() }}</h3>
              @defer (when archiveExpanded() || isPrinting()) {
                <app-project-archive-grid
                  [projects]="archivedProjects()"
                  [highlightedProjectId]="deepLinkedArchiveProjectId()" />
              }
            </app-disclosure-panel>
          }
          }
        }
      </div>

      @defer (when isLightboxOpen()) {
        <app-project-lightbox-modal
          [project]="lightboxProject()"
          [open]="isLightboxOpen()"
          [triggerElement]="lightboxTrigger()"
          [restoreFocusOnClose]="lightboxRestoreFocusOnClose()"
          [activeLayer]="lightboxActiveLayer()"
          [activeDecision]="lightboxActiveDecision()"
          [activeNode]="lightboxActiveNode()"
          [blueprintVariant]="lightboxBlueprintVariant()"
          [isInteractive]="isLightboxInteractive()"
          [previewSrc]="lightboxPreviewSrc()"
          (closed)="closeLightbox()"
          (layerSelected)="onLightboxLayerSelected($event)"
          (decisionSelected)="onLightboxDecisionSelected($event)"
          (nodeSelected)="onLightboxNodeSelected($event)"
          (discussRequested)="discussArchitectureFromLightbox($event)" />
      }
    </section>
  `,
  styles: [
    `
    :host { --g: var(--color-gold); --gb: color-mix(in srgb, var(--g), transparent 35%); --cb: var(--border-control-gold); --cl: var(--color-cream-light); }

    .projects-marquee, .project-card, .spotlight-content, .spotlight-media--blueprint, .project-header, .project-narrative { display: flex; flex-direction: column; }
    .project-playbill, .project-title-row, .project-tags, .project-links { display: flex; flex-wrap: wrap; align-items: center; }
    .project-header, .project-narrative, .project-tags { margin-bottom: 1.25rem; }

    .projects-marquee { gap: 1.1rem; }
    .reel-tablist { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border: 1px solid var(--cb); }
    .reel-tablist, .reel-tab, .playbill-platform { background: var(--cl); }
    .reel-tab, .project-playbill, .playbill-platform, .project-type, .narrative-label { font-family: var(--font-display); text-transform: uppercase; }
    .reel-tab, .project-narrative p, .project-description { color: var(--ink-primary); }

    .reel-tab {
      appearance: none; border: 0; border-bottom: 2px solid transparent; padding: 0.85rem 0.75rem;
      font: 600 0.68rem/1.35 var(--font-display); letter-spacing: 0.14em; text-align: center; cursor: pointer;
      transition: background-color var(--transition-fast), color var(--transition-fast);
      &:hover { background: var(--surface-subtle); }
      &.active { background: var(--surface-inverse); color: var(--color-on-dark); border-bottom-color: var(--g); }
    }

    .reel-tab + .reel-tab { border-left: 1px solid var(--cb); }
    .project-playbill { justify-content: space-between; gap: 0.75rem; padding-bottom: 0.75rem; margin-bottom: 1.5rem; border-bottom: 1px solid color-mix(in srgb, var(--g), transparent 60%); font-size: 0.72rem; font-weight: 700; line-height: 1; letter-spacing: 0.2em; }
    .playbill-number, .playbill-platform, .narrative-label { color: var(--color-gold-text); }
    .playbill-platform { border: 1px solid var(--gb); padding: 0.25rem 0.65rem; font-size: 0.64rem; letter-spacing: 0.16em; }

    .spotlight-body { display: grid; grid-template: 'header' 'details' / 1fr; gap: 0 2rem; align-items: start; }
    .spotlight-body.has-preview { grid-template: 'media header' auto 'media details' 1fr / minmax(240px, 5fr) minmax(0, 7fr); }
    .spotlight-media { grid-area: media; }
    .spotlight-content { min-width: 0; grid-area: details; }
    .spotlight-media--blueprint { gap: 0.9rem; position: sticky; top: calc(var(--nav-height) + 1rem); align-self: start; }

    .project-title-row { gap: 0.65rem; }
    .spotlight-adr { margin-bottom: 1.1rem; }

    .project-header { grid-area: header; min-width: 0; align-items: flex-start; gap: 0.55rem; }
    .project-header h3 { margin-bottom: 0; font-size: clamp(1.35rem, 2.4vw, 1.85rem); letter-spacing: 0.14em; }
    .project-type { font-size: 0.68rem; letter-spacing: 0.18em; padding: 0.25rem 0.7rem; background: var(--color-black); color: var(--color-on-dark); border: 1px solid transparent; }

    .project-narrative { gap: 0.9rem; }
    .project-narrative p, .project-description { margin-bottom: 0; line-height: 1.65; }
    .narrative-label { font-size: 0.78rem; letter-spacing: 0.12em; }
    .project-tags { gap: 0.45rem; }
    .project-tag-item { display: inline-flex; }
    .project-links { gap: 0.75rem; margin-top: 0.25rem; }
    .projects-archive-disclosure { margin-top: 1.5rem; }
    .projects-archive-print-heading { display: none; }

    @container section-container (max-width: 640px) {
      .reel-tablist { grid-template-columns: 1fr; }
      .spotlight-body.has-preview { grid-template: 'header' 'media' 'details' / 1fr; }
      .reel-tab { text-align: left; }
      .reel-tab + .reel-tab { border-left: 0; border-top: 1px solid var(--cb); }
      .spotlight-media { max-width: 420px; margin: 0 auto 1.5rem; }
      .spotlight-media--blueprint { position: static; max-width: 100%; }
    }
  `,
  ],
})
export class ProjectsComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly highlightService = inject(SectionHighlightService);
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly viewModeService = inject(ViewModeService);
  private readonly contactContextService = inject(ContactContextService);
  private readonly profileService = inject(ProfileService);
  private readonly localeService = inject(LocaleService);
  private readonly printLifecycle = inject(PrintLifecycleService);
  protected readonly webMcpInspector = inject(WebMcpInspectorService);
  readonly copy = this.localeService.copy;
  profile = this.profileService.profile;
  readonly isPrintingInput = input<boolean | null>(null, { alias: 'isPrinting' });
  readonly isPrinting = computed(() => this.isPrintingInput() ?? this.printLifecycle.isPrinting());

  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('projectTab');
  private briefResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private briefAnnounceTimerId: ReturnType<typeof setTimeout> | null = null;
  private contactFocusObserver: MutationObserver | null = null;
  private contactFocusTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  readonly archiveExpanded = signal(false);
  readonly selectedTabIndex = signal(0);
  readonly selectedLayerByProject = signal<Record<string, string>>({});
  readonly selectedDecisionByProject = signal<Record<string, string | null>>({});
  readonly selectedNodeByProject = signal<Record<string, BlueprintNodeSelection | null>>({});
  readonly deepLinkedArchiveProjectId = signal<string | null>(null);
  readonly lightboxProjectId = signal<string | null>(null);
  readonly lightboxProject = computed<Project | null>(() => {
    const id = this.lightboxProjectId();
    if (!id) return null;
    return this.featuredProjects().find((project) => project.id === id) ?? null;
  });
  readonly lightboxTrigger = signal<HTMLElement | null>(null);
  readonly lightboxRestoreFocusOnClose = signal(true);
  readonly isLightboxOpen = computed(() => this.lightboxProject() !== null);
  readonly isLightboxInteractive = computed(() => {
    const project = this.lightboxProject();
    return project
      ? (this.projectBlueprintStateById().get(project.id)?.hasInteractiveBlueprint ?? false)
      : false;
  });
  readonly lightboxActiveLayer = computed<ProfileProjectLayer | null>(() => {
    const project = this.lightboxProject();
    return project ? (this.projectBlueprintStateById().get(project.id)?.activeLayer ?? null) : null;
  });
  readonly lightboxActiveDecision = computed<ProfileProjectDecision | null>(() => {
    const project = this.lightboxProject();
    return project
      ? (this.projectBlueprintStateById().get(project.id)?.activeDecision ?? null)
      : null;
  });
  readonly lightboxActiveNode = computed<BlueprintNodeSelection | null>(() => {
    const project = this.lightboxProject();
    return project ? (this.projectBlueprintStateById().get(project.id)?.activeNode ?? null) : null;
  });
  readonly lightboxBlueprintVariant = computed<BlueprintVariant>(() => {
    const project = this.lightboxProject();
    return project
      ? (this.projectBlueprintStateById().get(project.id)?.blueprintVariant ?? 'nx-monorepo')
      : 'nx-monorepo';
  });
  readonly lightboxPreviewSrc = computed<string>(() => {
    const preview = this.lightboxProject()?.preview;
    return preview ? this.getPreviewSrc(preview) : '';
  });
  readonly briefCopied = signal(false);
  readonly briefStatusMessage = signal('');
  readonly isLoading = computed(() => this.profileService.isLoading?.() ?? false);
  readonly error = computed(() => this.profileService.error?.() ?? null);
  readonly localeSwitchError = computed(() => this.profileService.localeSwitchError?.() ?? null);
  readonly asyncStateMode = computed<SectionAsyncStateMode>(() => {
    if (this.profile() === null && this.error()) return 'error';
    if (this.profile() === null && this.isLoading()) return 'loading';
    if (this.profile() !== null && this.localeSwitchError()) return 'locale-error';
    return 'idle';
  });

  constructor() {
    if (this.profileService.requestFullProfile) {
      this.profileService.requestFullProfile();
    } else {
      void this.profileService.ensureFullProfileLoaded?.().catch(() => undefined);
    }
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.clearBriefTimers();
      this.clearContactFocusObserver();
    });

    effect(() => {
      const section = this.keyboardNav.activeHashSection?.();
      const subPath = this.keyboardNav.activeHashSubPath?.();
      const params = this.keyboardNav.activeHashParams?.() ?? {};
      const featured = this.featuredProjects();
      const archived = this.archivedProjects();

      if (section && section !== 'projects') {
        untracked(() => {
          if (this.deepLinkedArchiveProjectId() !== null) {
            this.deepLinkedArchiveProjectId.set(null);
          }
        });
        return;
      }

      const projectSlug = subPath?.trim() || params['project']?.trim() || null;
      if (!projectSlug || (featured.length === 0 && archived.length === 0)) {
        return;
      }

      const normalized = projectSlug.toLowerCase();
      const matchedFeaturedIndex = featured.findIndex(
        (project) =>
          project.slug?.toLowerCase() === normalized ||
          resolveProjectSlug(project) === normalized ||
          project.id.toLowerCase() === normalized
      );

      if (matchedFeaturedIndex !== -1) {
        const matchedProject = featured[matchedFeaturedIndex];
        untracked(() => {
          if (this.deepLinkedArchiveProjectId() !== null) {
            this.deepLinkedArchiveProjectId.set(null);
          }
          if (this.selectedTabIndex() !== matchedFeaturedIndex) {
            this.selectedTabIndex.set(matchedFeaturedIndex);
            this.resetBriefCopyState();
          }
          this.hydrateProjectHashParams(matchedProject, params);
        });
        return;
      }

      const matchedArchived = archived.find(
        (project) =>
          project.slug?.toLowerCase() === normalized ||
          resolveProjectSlug(project) === normalized ||
          project.id.toLowerCase() === normalized
      );

      if (matchedArchived) {
        untracked(() => {
          if (!this.archiveExpanded()) {
            this.archiveExpanded.set(true);
          }
          if (this.deepLinkedArchiveProjectId() !== matchedArchived.id) {
            this.deepLinkedArchiveProjectId.set(matchedArchived.id);
          }
        });
      }
    });

    effect(() => {
      const highlighted = this.highlightService.highlightedProjectIds();
      if (highlighted.size === 0) return;

      const featuredIndex = this.featuredProjects().findIndex((project) =>
        highlighted.has(project.id)
      );
      if (featuredIndex !== -1 && untracked(() => this.selectedTabIndex()) !== featuredIndex) {
        this.selectedTabIndex.set(featuredIndex);
        this.resetBriefCopyState();
      }

      const hasArchivedMatch = this.archivedProjects().some((project) =>
        highlighted.has(project.id)
      );
      if (hasArchivedMatch && !this.archiveExpanded()) {
        this.archiveExpanded.set(true);
      }
    });
  }

  retryLoad(): void {
    void this.profileService.retryLoad?.();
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
    return (
      this.highlightService.highlightedProjectIds().has(projectId) ||
      this.deepLinkedArchiveProjectId() === projectId
    );
  }

  getProjectCopyLabel(project: Project): string {
    const parts = [project.name];
    if (this.hasInteractiveBlueprint(project)) {
      const adr = this.getActiveDecision(project);
      if (adr) {
        parts.push(adr.code);
      }
      const activeLayer = this.getActiveLayer(project);
      const activeNode = this.getActiveNode(project);
      const selectedNode = activeNode ? activeLayer?.nodes?.[activeNode.nodeIndex] : null;
      if (selectedNode?.title) {
        parts.push(selectedNode.title);
      }
    }
    return parts.join(' · ');
  }

  buildProjectHashParams(project: Project): Record<string, string> {
    if (!this.hasInteractiveBlueprint(project)) {
      return {};
    }
    const params: Record<string, string> = {};
    const layer = this.getActiveLayer(project);
    const adr = this.getActiveDecision(project);
    const node = this.getActiveNode(project);
    if (layer) {
      params['layer'] = layer.id;
    }
    if (adr) {
      params['adr'] = adr.code;
    }
    if (node) {
      params['node'] = String(node.nodeIndex);
    }
    return params;
  }

  private syncProjectHash(project: Project, historyMode: HistoryMode = 'replace'): void {
    const slug = resolveProjectSlug(project);
    const params = this.buildProjectHashParams(project);
    if (typeof this.keyboardNav.setSectionHashState === 'function') {
      this.keyboardNav.setSectionHashState('projects', slug, params, historyMode);
    } else {
      this.keyboardNav.setSectionSubHash?.('projects', slug);
    }
  }

  private hydrateProjectHashParams(
    project: Project,
    params: Readonly<Record<string, string>>
  ): void {
    if (!this.hasInteractiveBlueprint(project)) {
      return;
    }

    const layerParam = params['layer']?.trim().toLowerCase() || null;
    const adrParam = params['adr']?.trim().toLowerCase() || null;
    const nodeParam = params['node']?.trim() ?? null;

    const matchedDecision = adrParam
      ? (project.decisions?.find(
          (decision) =>
            decision.code.toLowerCase() === adrParam || decision.id.toLowerCase() === adrParam
        ) ?? null)
      : null;

    const matchedLayer = layerParam
      ? (project.layers?.find(
          (layer) =>
            layer.id.toLowerCase() === layerParam || layer.code.toLowerCase() === layerParam
        ) ?? null)
      : matchedDecision
        ? (project.layers?.find(
            (layer) =>
              layer.id === matchedDecision.layerId || layer.decisionId === matchedDecision.id
          ) ?? null)
        : null;

    const resolvedLayer = resolveProjectLayer(project, matchedLayer?.id ?? null);
    if (resolvedLayer && this.selectedLayerByProject()[project.id] !== resolvedLayer.id) {
      this.selectedLayerByProject.update((current) => ({
        ...current,
        [project.id]: resolvedLayer.id,
      }));
    }

    const nextDecisionId = matchedDecision?.id ?? null;
    if ((this.selectedDecisionByProject()[project.id] ?? null) !== nextDecisionId) {
      this.selectedDecisionByProject.update((current) => ({
        ...current,
        [project.id]: nextDecisionId,
      }));
    }

    let nextNode: BlueprintNodeSelection | null = null;
    if (resolvedLayer && nodeParam !== null && /^\d+$/.test(nodeParam)) {
      const parsedIndex = Number.parseInt(nodeParam, 10);
      if (resolvedLayer.nodes && parsedIndex >= 0 && parsedIndex < resolvedLayer.nodes.length) {
        nextNode = { layerId: resolvedLayer.id, nodeIndex: parsedIndex };
      }
    }

    const currentNode = this.selectedNodeByProject()[project.id] ?? null;
    if (
      currentNode?.layerId !== nextNode?.layerId ||
      currentNode?.nodeIndex !== nextNode?.nodeIndex
    ) {
      this.selectedNodeByProject.update((current) => ({
        ...current,
        [project.id]: nextNode,
      }));
    }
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

  formatSkillLabel(skillName: string): string {
    return formatSkillDisplayLabel(skillName, this.localeService.locale());
  }

  getTechAriaLabel(tech: string, targetSkill: string): string {
    const t = this.copy().projects;
    const techLabel = this.formatSkillLabel(tech);
    const targetLabel = this.formatSkillLabel(targetSkill);
    const label =
      normalizeSkillName(tech) === normalizeSkillName(targetSkill)
        ? techLabel
        : `${techLabel} (${targetLabel})`;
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

  readonly visibleFeaturedProjects = computed<Array<{ project: Project; index: number }>>(() => {
    const featured = this.featuredProjects();
    if (featured.length === 0) return [];
    if (this.isPrinting()) {
      return featured.map((project, index) => ({ project, index }));
    }
    const activeIndex = this.activeTabIndex();
    const active = featured[activeIndex];
    return active ? [{ project: active, index: activeIndex }] : [];
  });

  readonly featuredTabViewModels = computed<readonly FeaturedProjectTabViewModel[]>(() => {
    const activeIndex = this.activeTabIndex();
    return this.featuredProjects().map((project, index) => ({
      project,
      index,
      prodNumber: this.formatProdNumber(index + 1),
      isActive: activeIndex === index,
    }));
  });

  private readonly projectTechMetadataById = computed<
    ReadonlyMap<string, readonly ProjectTechMetadata[]>
  >(() => {
    const skillMap = this.skillNameByKey();
    const map = new Map<string, readonly ProjectTechMetadata[]>();

    for (const project of this.featuredProjects()) {
      const relatedSkills = project.relatedSkills ?? [];
      const metadata: ProjectTechMetadata[] = project.technologies.map((tech) => {
        const evidenceKeys = resolveSkillEvidenceKeys(tech);
        let targetSkill: string | null = null;

        if (skillMap.size > 0) {
          for (const key of evidenceKeys) {
            const matched = skillMap.get(key);
            if (matched) {
              targetSkill = matched;
              break;
            }
          }

          if (!targetSkill && relatedSkills.length > 0 && evidenceKeys.length > 0) {
            const techKeySet = new Set(evidenceKeys);
            for (const related of relatedSkills) {
              const relatedKeys = resolveSkillEvidenceKeys(related);
              if (relatedKeys.some((key) => techKeySet.has(key))) {
                for (const key of relatedKeys) {
                  const matched = skillMap.get(key);
                  if (matched) {
                    targetSkill = matched;
                    break;
                  }
                }
                if (targetSkill) break;
              }
            }
          }
        }

        return { tech, targetSkill, evidenceKeys };
      });
      map.set(project.id, metadata);
    }

    return map;
  });

  private readonly projectBlueprintStateById = computed<
    ReadonlyMap<string, ProjectBlueprintViewState>
  >(() => {
    const selectedLayers = this.selectedLayerByProject();
    const selectedDecisions = this.selectedDecisionByProject();
    const selectedNodes = this.selectedNodeByProject();
    const map = new Map<string, ProjectBlueprintViewState>();

    for (const project of this.featuredProjects()) {
      const hasInteractive = this.hasInteractiveBlueprint(project);
      const blueprintVariant = this.getBlueprintVariant(project);
      const activeLayer = resolveProjectLayer(project, selectedLayers[project.id]);
      const activeDecision = resolveProjectDecision(project, {
        layerId: selectedLayers[project.id],
        adrId: selectedDecisions[project.id],
      });
      const rawNode = selectedNodes[project.id] ?? null;
      const activeNode =
        rawNode &&
        activeLayer &&
        activeLayer.id === rawNode.layerId &&
        activeLayer.nodes &&
        activeLayer.nodes[rawNode.nodeIndex]
          ? rawNode
          : null;

      let hashParams: Readonly<Record<string, string>> = EMPTY_HASH_PARAMS;
      const copyParts = [project.name];

      if (hasInteractive) {
        const params: Record<string, string> = {};
        if (activeLayer) {
          params['layer'] = activeLayer.id;
        }
        if (activeDecision) {
          params['adr'] = activeDecision.code;
          copyParts.push(activeDecision.code);
        }
        if (activeNode) {
          params['node'] = String(activeNode.nodeIndex);
          const selectedNode = activeLayer?.nodes?.[activeNode.nodeIndex];
          if (selectedNode?.title) {
            copyParts.push(selectedNode.title);
          }
        }
        hashParams = params;
      }

      map.set(project.id, {
        hasInteractiveBlueprint: hasInteractive,
        blueprintVariant,
        activeLayer,
        activeDecision,
        activeNode,
        hashParams,
        copyLabel: copyParts.join(' · '),
      });
    }

    return map;
  });

  readonly visibleFeaturedProjectViewModels = computed<readonly FeaturedProjectViewModel[]>(() => {
    const visible = this.visibleFeaturedProjects();
    const blueprintStates = this.projectBlueprintStateById();
    const techMetadataMap = this.projectTechMetadataById();
    const highlightedIds = this.highlightService.highlightedProjectIds();
    const activeSkill = this.highlightService.activeSkillName();
    const normalizedActiveSkill = activeSkill ? normalizeSkillName(activeSkill) : null;
    const deepLinkedId = this.deepLinkedArchiveProjectId();
    const printing = this.isPrinting();
    const isNoir = this.viewModeService.isNoir();
    const locale = this.localeService.locale();
    const projectsCopy = this.copy().projects;

    return visible.map(({ project, index }) => {
      const bp = blueprintStates.get(project.id);
      const hasInteractiveBlueprint = bp?.hasInteractiveBlueprint ?? false;
      const isHighlighted = highlightedIds.has(project.id) || deepLinkedId === project.id;
      const techMetadata = techMetadataMap.get(project.id) ?? [];

      const technologies: ProjectTechnologyViewModel[] = techMetadata.map((item) => {
        const label = formatSkillDisplayLabel(item.tech, locale);
        const isInteractive = !printing && item.targetSkill !== null;
        const isMatch = Boolean(
          normalizedActiveSkill &&
            isHighlighted &&
            item.evidenceKeys.includes(normalizedActiveSkill)
        );

        let ariaLabel = '';
        if (isInteractive && item.targetSkill) {
          const targetLabel = formatSkillDisplayLabel(item.targetSkill, locale);
          const combinedLabel =
            normalizeSkillName(item.tech) === normalizeSkillName(item.targetSkill)
              ? label
              : `${label} (${targetLabel})`;
          ariaLabel = `${projectsCopy.viewSkillEvidenceAriaPrefix}${combinedLabel}${projectsCopy.viewSkillEvidenceAriaSuffix}`;
        }

        return {
          tech: item.tech,
          label,
          targetSkill: item.targetSkill,
          isInteractive,
          isMatch,
          ariaLabel,
        };
      });

      return {
        project,
        index,
        prodNumber: this.formatProdNumber(index + 1),
        isHighlighted,
        platform: project.category || this.getProjectPlatform(project),
        hasInteractiveBlueprint,
        isWebMcpShowcase: this.isWebMcpShowcaseProject(project),
        hasVisualDiagram: hasInteractiveBlueprint || Boolean(project.preview),
        blueprintVariant: bp?.blueprintVariant ?? 'nx-monorepo',
        layers: project.layers ?? EMPTY_LAYERS,
        decisions: project.decisions ?? EMPTY_DECISIONS,
        artifacts: project.artifacts ?? EMPTY_ARTIFACTS,
        activeLayer: bp?.activeLayer ?? null,
        activeLayerId: bp?.activeLayer?.id ?? null,
        activeDecision: bp?.activeDecision ?? null,
        activeNode: bp?.activeNode ?? null,
        copySectionId: project.slug ? `projects/${project.slug}` : null,
        hashParams: bp?.hashParams ?? EMPTY_HASH_PARAMS,
        copyLabel: bp?.copyLabel ?? project.name,
        previewSrc: project.preview
          ? isNoir
            ? (project.preview.srcNoir ?? project.preview.src)
            : project.preview.src
          : '',
        ctaLabel: resolveProjectCtaLabel(project, projectsCopy),
        srContext: resolveProjectSrContext(project),
        technologies,
      };
    });
  });

  readonly isArchivePanelExpanded = computed(() => this.archiveExpanded() || this.isPrinting());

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
    if (this.selectedTabIndex() !== nextIndex) {
      this.resetBriefCopyState();
    }
    this.selectedTabIndex.set(nextIndex);
    this.deepLinkedArchiveProjectId.set(null);

    const selectedProject = featured[nextIndex];
    if (selectedProject) {
      this.syncProjectHash(selectedProject, 'replace');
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

  isWebMcpShowcaseProject(project: Project): boolean {
    return project.id === 'proj-006' || resolveProjectSlug(project) === 'ai-systems-mcps';
  }

  openWebMcpInspector(event: Event): void {
    const trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.webMcpInspector.open({
      initialTool: 'get_projects',
      trigger,
    });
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
    return resolveProjectLayer(project, this.selectedLayerByProject()[project.id]);
  }

  getActiveDecision(project: Project): ProfileProjectDecision | null {
    return resolveProjectDecision(project, {
      layerId: this.selectedLayerByProject()[project.id],
      adrId: this.selectedDecisionByProject()[project.id],
    });
  }

  getActiveNode(project: Project): BlueprintNodeSelection | null {
    const selection = this.selectedNodeByProject()[project.id] ?? null;
    if (!selection) return null;

    const activeLayer = this.getActiveLayer(project);
    if (!activeLayer || activeLayer.id !== selection.layerId) return null;
    if (!activeLayer.nodes || !activeLayer.nodes[selection.nodeIndex]) return null;

    return selection;
  }

  selectLayer(projectId: string, layerId: string): void {
    this.selectedLayerByProject.update((current) => ({
      ...current,
      [projectId]: layerId,
    }));

    if (this.selectedDecisionByProject()[projectId]) {
      this.selectedDecisionByProject.update((current) => ({
        ...current,
        [projectId]: null,
      }));
    }

    const activeSelection = this.selectedNodeByProject()[projectId];
    if (activeSelection && activeSelection.layerId !== layerId) {
      this.selectedNodeByProject.update((current) => ({
        ...current,
        [projectId]: null,
      }));
    }

    const activeProject = this.activeFeaturedProject();
    if (activeProject && activeProject.id === projectId) {
      this.syncProjectHash(activeProject, 'replace');
    }
  }

  selectDecision(projectId: string, decision: ProfileProjectDecision): void {
    this.selectedDecisionByProject.update((current) => ({
      ...current,
      [projectId]: decision.id,
    }));

    if (decision.layerId) {
      const previousLayerId = this.selectedLayerByProject()[projectId];
      if (previousLayerId !== decision.layerId) {
        this.selectedLayerByProject.update((current) => ({
          ...current,
          [projectId]: decision.layerId,
        }));
      }

      const activeSelection = this.selectedNodeByProject()[projectId];
      if (activeSelection && activeSelection.layerId !== decision.layerId) {
        this.selectedNodeByProject.update((current) => ({
          ...current,
          [projectId]: null,
        }));
      }
    }

    const activeProject = this.activeFeaturedProject();
    if (activeProject && activeProject.id === projectId) {
      this.syncProjectHash(activeProject, 'replace');
    }
  }

  selectNode(projectId: string, selection: BlueprintNodeSelection | null): void {
    if (selection) {
      if (this.selectedLayerByProject()[projectId] !== selection.layerId) {
        this.selectedLayerByProject.update((current) => ({
          ...current,
          [projectId]: selection.layerId,
        }));
        if (this.selectedDecisionByProject()[projectId]) {
          this.selectedDecisionByProject.update((current) => ({
            ...current,
            [projectId]: null,
          }));
        }
      }
    }

    this.selectedNodeByProject.update((current) => ({
      ...current,
      [projectId]: selection,
    }));

    const activeProject = this.activeFeaturedProject();
    if (activeProject && activeProject.id === projectId) {
      this.syncProjectHash(activeProject, 'replace');
    }
  }

  buildArchitectureBrief(project: Project): string {
    return formatArchitectureBrief(
      project,
      this.getActiveLayer(project),
      this.getActiveDecision(project),
      this.localeService.locale()
    );
  }

  async copyProjectBrief(project: Project): Promise<void> {
    const brief = this.buildArchitectureBrief(project);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(brief);
        if (this.isDestroyed || this.activeFeaturedProject()?.id !== project.id) return;
        this.briefCopied.set(true);
        this.announceBriefStatus(this.copy().projects.briefCopiedStatus);
      } catch {
        if (this.isDestroyed || this.activeFeaturedProject()?.id !== project.id) return;
        this.briefCopied.set(false);
        this.announceBriefStatus(this.copy().projects.briefCopyErrorStatus);
      }
      return;
    }

    this.briefCopied.set(false);
    this.announceBriefStatus(this.copy().projects.briefCopyErrorStatus);
  }

  discussArchitecture(project: Project): void {
    const layer = this.getActiveLayer(project);
    const adr = this.getActiveDecision(project);
    this.contactContextService.setContext({
      projectId: project.id,
      layerId: layer?.id ?? null,
      adrId: adr?.id ?? null,
    });
    this.navigateToContact({
      project: resolveProjectSlug(project),
      layer: layer?.id ?? null,
      adr: adr?.code ?? null,
    });
  }

  discussArchitectureFromLightbox(project: Project): void {
    this.closeLightbox(false);
    this.discussArchitecture(project);
    this.scheduleContactFocus();
  }

  private scheduleContactFocus(): void {
    this.clearContactFocusObserver();
    afterNextRender(
      () => {
        if (this.isDestroyed) return;
        if (this.focusContactTarget()) return;

        if (typeof MutationObserver !== 'undefined' && this.document.body) {
          this.contactFocusObserver = new MutationObserver(() => {
            if (this.isDestroyed) {
              this.clearContactFocusObserver();
              return;
            }
            if (this.focusContactTarget()) {
              this.clearContactFocusObserver();
            }
          });
          this.contactFocusObserver.observe(this.document.body, {
            childList: true,
            subtree: true,
          });
          this.contactFocusTimeoutId = setTimeout(() => {
            this.clearContactFocusObserver();
            if (this.isDestroyed) return;
            const fallback = this.document.getElementById('contact');
            if (fallback) {
              if (!fallback.hasAttribute('tabindex')) {
                fallback.setAttribute('tabindex', '-1');
              }
              if (typeof fallback.focus === 'function') {
                fallback.focus({ preventScroll: true });
              }
            }
          }, 2500);
        }
      },
      { injector: this.injector }
    );
  }

  private focusContactTarget(): boolean {
    const target =
      this.document.querySelector<HTMLElement>(
        '#contact [data-testid="contact-inquiry-context"]'
      ) ?? this.document.getElementById('contact-title');
    if (!target) return false;

    if (!target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
    }
    if (typeof target.focus === 'function') {
      target.focus({ preventScroll: true });
    }
    return true;
  }

  private clearContactFocusObserver(): void {
    this.contactFocusObserver?.disconnect();
    this.contactFocusObserver = null;
    if (this.contactFocusTimeoutId !== null) {
      clearTimeout(this.contactFocusTimeoutId);
      this.contactFocusTimeoutId = null;
    }
  }

  private resetBriefCopyState(): void {
    this.clearBriefTimers();
    this.briefCopied.set(false);
    this.briefStatusMessage.set('');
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
    this.lightboxRestoreFocusOnClose.set(true);
    this.lightboxTrigger.set(trigger instanceof HTMLElement ? trigger : null);
    this.lightboxProjectId.set(project.id);
  }

  closeLightbox(restoreFocus = true): void {
    this.lightboxRestoreFocusOnClose.set(restoreFocus);
    this.lightboxProjectId.set(null);
  }

  onLightboxLayerSelected(layerId: string): void {
    const project = this.lightboxProject();
    if (project) {
      this.selectLayer(project.id, layerId);
    }
  }

  onLightboxDecisionSelected(decision: ProfileProjectDecision): void {
    const project = this.lightboxProject();
    if (project) {
      this.selectDecision(project.id, decision);
    }
  }

  onLightboxNodeSelected(selection: BlueprintNodeSelection | null): void {
    const project = this.lightboxProject();
    if (project) {
      this.selectNode(project.id, selection);
    }
  }

  toggleArchive(): void {
    this.archiveExpanded.update((expanded) => !expanded);
  }

  navigateToContact(params?: HashParamInput | null): void {
    if (params) {
      this.keyboardNav.navigateToSectionById('contact', 'smooth', undefined, 'push', null, {
        params,
      });
      return;
    }
    this.keyboardNav.navigateToSectionById('contact');
  }

  formatProdNumber(index: number): string {
    return index.toString().padStart(2, '0');
  }

  getPreviewSrc(preview: NonNullable<Project['preview']>): string {
    return this.viewModeService.isNoir() ? (preview.srcNoir ?? preview.src) : preview.src;
  }

  getProjectPlatform(project: Project): string {
    const host = getProjectPlatformHost(project.url);
    if (host === 'github') return 'GITHUB';
    if (host === 'youtube') return 'YOUTUBE';
    return this.copy().projects.archivePlatform;
  }

  getProjectCtaLabel(project: Project): string {
    return resolveProjectCtaLabel(project, this.copy().projects);
  }

  getProjectSrContext(project: Project): string {
    return resolveProjectSrContext(project);
  }
}
