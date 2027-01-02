import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  effect,
  Injector,
  inject,
  signal,
  untracked,
} from '@angular/core';
import {
  type CareerStage,
  LocaleService,
  PrintLifecycleService,
  type ProfileExperience,
  type ProfileProject,
  ProfileService,
  ViewModeService,
} from '@core';
import { DateRangePipe } from '@core/pipes/date-range.pipe';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import {
  formatSkillDisplayLabel,
  getAchievements,
  getFirstParagraph,
  normalizeSkillName,
  sortSkillsByPriority,
} from '@core/utils/profile-curation.mjs';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';
import { DecoTagStylesComponent } from '@shared/ui/deco-tag-styles/deco-tag-styles.component';
import { DisclosurePanelComponent } from '@shared/ui/disclosure-panel/disclosure-panel.component';
import {
  SectionAsyncStateComponent,
  type SectionAsyncStateMode,
} from '@shared/ui/section-async-state/section-async-state.component';
import {
  buildCareerArcModel,
  type CareerStageFilter,
  resolveCareerStage,
} from './experience-career-arc';
import { ExperienceCareerArcComponent } from './experience-career-arc.component';
import { ExperienceFilmStylesComponent } from './experience-film-styles.component';
import { ExperienceRelatedProjectsComponent } from './experience-related-projects.component';

const INITIAL_VISIBLE_SKILLS = 5;

@Component({
  selector: 'app-experience',
  imports: [
    DateRangePipe,
    DecoTagStylesComponent,
    DisclosurePanelComponent,
    ExperienceCareerArcComponent,
    ExperienceFilmStylesComponent,
    ExperienceRelatedProjectsComponent,
    SectionAsyncStateComponent,
    SectionCopyLinkComponent,
  ],
  template: `
    <app-deco-tag-styles />
    <app-experience-film-styles />
    <section 
      class="section-transition experience-section" 
      id="experience"
      aria-labelledby="experience-title"
      role="region"
      data-testid="experience-section">
      <div class="container">
        <div class="section-heading-row">
          <h2 class="text-center" id="experience-title">{{ copy().experience.title }}</h2>
          <app-section-copy-link
            sectionId="experience"
            [sectionLabel]="copy().experience.title" />
        </div>
        
        <div class="divider-deco mb-6" aria-hidden="true">
          <div class="divider-icon">
            <span>★</span>
          </div>
        </div>

        <app-section-async-state
          [mode]="asyncStateMode()"
          [sectionTitle]="copy().experience.title"
          [retrying]="isLoading()"
          variant="tall"
          focusTargetId="experience-title"
          (retry)="retryLoad()"
        />

        @if (asyncStateMode() !== 'error' && asyncStateMode() !== 'loading') {
        @if (careerArc().totalRoles > 0) {
          <app-experience-career-arc
            [arc]="careerArc()"
            [activeStage]="activeStage()"
            [activeTakeId]="activeTakeId()"
            [statusAnnouncement]="filterStatusAnnouncement()"
            [copy]="copy().experience"
            (stageSelect)="selectStage($event)"
            (takeSelect)="jumpToTake($event)" />
        }

        <ul class="film-strip timeline" role="list" [attr.aria-label]="copy().experience.timelineAriaLabel" data-testid="experience-timeline">
          @for (exp of visibleExperiences(); track exp.id) {
            <li class="timeline-list-item">
              <article 
                class="reel-frame timeline-item" 
                [id]="'experience-item-' + exp.id"
                [class.is-current]="exp.isCurrent"
                [class.is-highlighted]="isHighlighted(exp.id)"
                [attr.tabindex]="isHighlighted(exp.id) ? -1 : null"
                [attr.aria-label]="exp.title + copy().experience.atConnector + exp.company" 
                data-testid="experience-item">
                <div class="frame-slate">
                  <div class="slate-left">
                    <span class="slate-take" aria-hidden="true">{{ copy().experience.takeLabel }} {{ formatFrameNumber(getExperienceNumber(exp.id)) }}</span>
                    @if (exp.isCurrent) {
                      <span class="slate-headliner-badge" data-testid="experience-current-badge">
                        {{ copy().experience.currentRoleBadge }}
                      </span>
                    }
                  </div>
                  <span class="slate-scene" aria-hidden="true">{{ copy().experience.sceneLabel }} {{ profile()?.experience?.length }}-{{ formatFrameNumber(getExperienceNumber(exp.id)) }}</span>
                </div>
                <div class="card-deco frame-card timeline-card">
                  <header class="timeline-header">
                    <h3 data-testid="experience-title">{{ exp.title }}</h3>
                    <span class="timeline-company" data-testid="experience-company">{{ exp.company }}</span>
                    <time class="timeline-date" [attr.datetime]="exp.startDate" data-testid="experience-date">
                      {{ exp.startDate | dateRange:exp.endDate:exp.isCurrent }}
                    </time>
                  </header>
                  
                  @if (getSummary(exp); as summary) {
                    <p class="timeline-description" data-testid="experience-summary">
                      {{ summary }}
                    </p>
                  }

                  @if (getHighlights(exp); as highlights) {
                    @if (highlights.length > 0) {
                      <ul class="timeline-achievements deco-list" role="list" [attr.aria-label]="copy().experience.achievementsAriaLabel">
                        @for (achievement of highlights; track achievement) {
                          <li>{{ achievement }}</li>
                        }
                      </ul>
                    }
                  }

                  @if (hasArchitecturalNotes(exp)) {
                    <app-disclosure-panel
                      class="directors-cut-disclosure"
                      [label]="copy().experience.directorsCutLabel"
                      [toggleId]="'exp-notes-toggle-' + exp.id"
                      [panelId]="'exp-notes-' + exp.id"
                      containerTestId="experience-notes"
                      toggleTestId="experience-notes-toggle"
                      panelTestId="experience-notes-panel"
                      [expanded]="isNotesExpanded(exp.id) || isPrinting()"
                      (expandedChange)="setNotesExpanded(exp.id, $event)">
                      <div class="directors-cut-rows">
                        @if (exp.scope) {
                          <p class="directors-cut-row" data-testid="experience-scope">
                            <span class="directors-cut-label deco-kicker deco-kicker--accent">{{ copy().experience.scopeLabel }}</span>
                            <span>{{ exp.scope }}</span>
                          </p>
                        }
                        @if (exp.impact) {
                          <p class="directors-cut-row" data-testid="experience-impact">
                            <span class="directors-cut-label deco-kicker deco-kicker--accent">{{ copy().experience.impactLabel }}</span>
                            <span>{{ exp.impact }}</span>
                          </p>
                        }
                      </div>
                    </app-disclosure-panel>
                  }

                  @if (getRelatedProjects(exp); as relatedProjects) {
                    @if (relatedProjects.length > 0) {
                      <app-experience-related-projects
                        [projects]="relatedProjects"
                        (projectSelect)="openRelatedProject($event)" />
                    }
                  }

                  @if (exp.skills.length > 0) {
                    <ul
                      class="timeline-tags deco-list"
                      [id]="'exp-skills-' + exp.id"
                      role="list"
                      [attr.aria-label]="copy().experience.technologiesAriaLabel">
                      @for (skill of getVisibleSkills(exp); track skill) {
                        <li class="timeline-tag-item">
                          <button
                            type="button"
                            class="tag-deco experience-skill-btn deco-skill-btn"
                            [class.is-skill-match]="isMatchingSkill(exp.id, skill)"
                            [attr.aria-label]="
                              copy().experience.viewSkillEvidenceAriaPrefix +
                              formatSkillLabel(skill) +
                              copy().experience.viewSkillEvidenceAriaSuffix
                            "
                            (click)="selectSkill(skill)"
                            data-testid="experience-skill-tag">
                            <span class="tag-label">{{ formatSkillLabel(skill) }}</span>
                            <span class="tag-arrow" aria-hidden="true">→</span>
                          </button>
                        </li>
                      }
                      @if (getHiddenSkillsCount(exp) > 0) {
                        <li class="tag-toggle-item">
                          <button
                            type="button"
                            class="tag-deco tag-deco--toggle"
                            [attr.aria-expanded]="isExpanded(exp.id)"
                            [attr.aria-controls]="'exp-skills-' + exp.id"
                            [attr.aria-label]="
                              isExpanded(exp.id)
                                ? copy().experience.showLessTechAriaPrefix + exp.title
                                : copy().experience.showMoreTechAriaPrefix +
                                  getHiddenSkillsCount(exp) +
                                  copy().experience.showMoreTechAriaMiddle +
                                  exp.title
                            "
                            (click)="toggleSkills(exp.id)"
                            data-testid="experience-skills-toggle">
                            {{
                              isExpanded(exp.id)
                                ? copy().experience.showLess
                                : '+' + getHiddenSkillsCount(exp) + ' ' + copy().experience.moreSuffix
                            }}
                          </button>
                        </li>
                      }
                    </ul>
                  }
                </div>
              </article>
            </li>
          }
        </ul>
        }
      </div>
    </section>
  `,
  styles: [
    `
    :host { --g: var(--color-gold); --gd: var(--color-gold-dark); --ag: var(--accent-gold); --ags: var(--accent-gold-strong); --b: var(--color-black); --c: var(--color-cream); --fd: var(--font-display); }

    .timeline-list-item { margin-bottom: 1.5rem; &:last-child { margin-bottom: 0; } }

    .reel-frame {
      position: relative; transition: var(--transition-normal); transition-property: transform, box-shadow;
      &:hover { transform: scale(1.01); }
      &.is-highlighted { outline: 3px solid var(--ag); outline-offset: 4px; box-shadow: 0 0 0 6px color-mix(in srgb, var(--ag), transparent 72%); }
      &.is-current .frame-card { border-left: 3px solid var(--ags); }
    }

    @media (prefers-reduced-motion: no-preference) {
      @supports (animation-timeline: view()) {
        .reel-frame { animation: filmReveal linear both; animation-timeline: view(); animation-range: entry 5% cover 25%; }
      }
    }

    @keyframes filmReveal { from { opacity: 0; transform: translateY(24px) scale(0.96); } 40% { opacity: 0.85; } to { opacity: 1; transform: none; } }

    .frame-card {
      position: relative; border: 2px solid var(--g); border-top: 0; background: var(--c); padding: 1.5rem;
      box-shadow: inset 0 0 0 4px var(--color-cream-dark), inset 0 0 0 5px var(--g);
      &::before, &::after { content: ''; position: absolute; top: 50%; width: 0.7rem; height: 0.7rem; background: var(--g); border: 2px solid var(--b); transform: translateY(-50%) rotate(45deg); }
      &::before { left: -1.2rem; }
      &::after { right: -1.2rem; }
    }

    .timeline-header { margin-bottom: 1rem; padding-bottom: 0.75rem; border-bottom: 1px dashed var(--gd); }
    h3 { margin-bottom: 0.25rem; }
    .timeline-company { display: block; font: 0.9rem var(--fd); color: var(--color-gold-text); letter-spacing: 0.1em; }
    .timeline-date { display: block; font: 0.8rem var(--fd); color: var(--color-bronze); margin-top: 0.25rem; }

    .timeline-achievements {
      margin: 1rem 0;
      li { position: relative; padding-left: 1.5rem; margin-bottom: 0.5rem; font-size: 0.95rem; &::before { content: '▸'; position: absolute; left: 0; color: var(--g); } }
    }
    .directors-cut-disclosure { margin: 1rem 0; }
    .directors-cut-rows { display: grid; gap: 0.45rem; }
    .directors-cut-row { margin: 0; font-size: 0.9rem; line-height: 1.5; }
    .directors-cut-label { font-size: 0.7rem; line-height: 1; letter-spacing: 0.16em; margin-right: 0.5rem; }

    .timeline-tags { display: flex; flex-wrap: wrap; align-items: center; margin-top: 1rem; }
    .timeline-tag-item { display: inline-flex; align-items: center; }

    @container section-container (max-width: 720px) {
      .frame-card { padding: 1rem; &::before, &::after { display: none; } }
    }

    @media (prefers-reduced-motion: reduce) { .reel-frame { transform: none !important; animation: none; opacity: 1; } }
    `,
  ],
})
export class ExperienceComponent {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly highlightService = inject(SectionHighlightService);
  private readonly localeService = inject(LocaleService);
  private readonly profileService = inject(ProfileService);
  private readonly printLifecycle = inject(PrintLifecycleService);
  private readonly viewModeService = inject(ViewModeService);
  readonly isPrinting = this.printLifecycle.isPrinting;
  readonly copy = this.localeService.copy;
  profile = this.profileService.profile;
  readonly activeStage = signal<CareerStageFilter>('all');
  readonly activeTakeId = signal<string | null>(null);
  readonly filterStatusAnnouncement = signal<string>('');
  readonly careerArc = computed(() =>
    buildCareerArcModel(this.profile()?.experience ?? [], this.localeService.locale())
  );
  readonly experienceIndexById = computed<Map<string, number>>(() => {
    const experiences = this.profile()?.experience ?? [];
    return new Map(experiences.map((exp, index) => [exp.id, index + 1]));
  });
  readonly visibleExperiences = computed<readonly ProfileExperience[]>(() => {
    const experiences = this.profile()?.experience ?? [];
    if (this.isPrinting() || this.activeStage() === 'all') {
      return experiences;
    }
    const stage = this.activeStage();
    return experiences.filter((exp) => resolveCareerStage(exp) === stage);
  });
  readonly isLoading = computed(() => this.profileService.isLoading?.() ?? false);
  readonly error = computed(() => this.profileService.error?.() ?? null);
  readonly localeSwitchError = computed(() => this.profileService.localeSwitchError?.() ?? null);
  readonly asyncStateMode = computed<SectionAsyncStateMode>(() => {
    if (this.profile() === null && this.error()) return 'error';
    if (this.profile() === null && this.isLoading()) return 'loading';
    if (this.localeSwitchError()) return 'locale-error';
    return 'idle';
  });

  private readonly autoExpandedNoteIds = new Set<string>();
  private readonly projectsById = computed<Map<string, ProfileProject>>(() => {
    const projects = this.profile()?.projects ?? [];
    return new Map(projects.map((project) => [project.id, project]));
  });

  readonly expandedExperiences = signal<ReadonlySet<string>>(new Set());
  readonly expandedNotes = signal<ReadonlySet<string>>(this.getInitialExpandedNoteIds());

  constructor() {
    if (this.profileService.requestFullProfile) {
      this.profileService.requestFullProfile();
    } else {
      void this.profileService.ensureFullProfileLoaded?.().catch(() => undefined);
    }
    effect(() => {
      const experiences = this.profile()?.experience ?? [];
      const toAutoExpand: string[] = [];

      for (const exp of experiences) {
        if (
          exp.isCurrent &&
          this.hasArchitecturalNotes(exp) &&
          !this.autoExpandedNoteIds.has(exp.id)
        ) {
          this.autoExpandedNoteIds.add(exp.id);
          toAutoExpand.push(exp.id);
        }
      }

      if (toAutoExpand.length > 0) {
        this.expandedNotes.update((current) => {
          const next = new Set(current);
          for (const id of toAutoExpand) {
            next.add(id);
          }
          return next;
        });
      }
    });
    effect(() => {
      const highlighted = this.highlightService.highlightedExperienceIds();
      if (highlighted.size === 0) return;

      const experiences = this.profile()?.experience ?? [];
      const currentStage = untracked(() => this.activeStage());
      if (currentStage !== 'all') {
        const hasHiddenHighlightedRole = experiences.some(
          (exp) => highlighted.has(exp.id) && resolveCareerStage(exp) !== currentStage
        );
        if (hasHiddenHighlightedRole) {
          this.activeStage.set('all');
          this.filterStatusAnnouncement.set(
            this.buildFilterAnnouncement('all', experiences.length)
          );
        }
      }

      const activeSkill = this.highlightService.activeSkillName();
      if (!activeSkill) return;

      const normalizedTarget = normalizeSkillName(activeSkill);
      const toExpand: string[] = [];

      for (const exp of experiences) {
        if (!highlighted.has(exp.id)) continue;
        const sorted = this.getSortedSkills(exp.skills);
        const matchIndex = sorted.findIndex((s) => normalizeSkillName(s) === normalizedTarget);
        if (matchIndex >= INITIAL_VISIBLE_SKILLS) {
          toExpand.push(exp.id);
        }
      }

      if (toExpand.length > 0) {
        this.expandedExperiences.update((current) => {
          const next = new Set(current);
          for (const id of toExpand) {
            next.add(id);
          }
          return next;
        });
      }
    });
  }

  isHighlighted(expId: string): boolean {
    return this.highlightService.highlightedExperienceIds().has(expId);
  }

  isMatchingSkill(expId: string, skill: string): boolean {
    const activeSkill = this.highlightService.activeSkillName();
    if (!activeSkill || !this.isHighlighted(expId)) return false;
    return normalizeSkillName(skill) === normalizeSkillName(activeSkill);
  }

  isExpanded(expId: string): boolean {
    return this.expandedExperiences().has(expId);
  }

  toggleSkills(expId: string): void {
    this.expandedExperiences.update((current) => {
      const next = new Set(current);
      if (next.has(expId)) {
        next.delete(expId);
      } else {
        next.add(expId);
      }
      return next;
    });
  }

  isNotesExpanded(expId: string): boolean {
    return this.expandedNotes().has(expId);
  }

  setNotesExpanded(expId: string, expanded: boolean): void {
    this.expandedNotes.update((current) => {
      const next = new Set(current);
      if (expanded) {
        next.add(expId);
      } else {
        next.delete(expId);
      }
      return next;
    });
  }

  toggleNotes(expId: string): void {
    this.setNotesExpanded(expId, !this.isNotesExpanded(expId));
  }

  hasArchitecturalNotes(exp: ProfileExperience): boolean {
    return Boolean(exp.scope?.trim() || exp.impact?.trim());
  }

  getRelatedProjects(exp: ProfileExperience): ProfileProject[] {
    const ids = exp.relatedProjectIds;
    if (!ids || ids.length === 0) return [];
    const lookup = this.projectsById();
    const matched: ProfileProject[] = [];
    for (const id of ids) {
      const project = lookup.get(id);
      if (project) {
        matched.push(project);
      }
    }
    return matched;
  }

  openRelatedProject(project: ProfileProject): void {
    this.highlightService.highlightAndNavigate({
      section: 'projects',
      itemIds: [project.id],
      focusItemId: project.id,
      subPath: project.slug ?? undefined,
    });
  }

  selectSkill(skillName: string): void {
    this.highlightService.selectSkillAndNavigate(skillName);
  }

  retryLoad(): void {
    void this.profileService.retryLoad?.();
  }

  formatSkillLabel(skillName: string): string {
    return formatSkillDisplayLabel(skillName, this.localeService.locale());
  }

  private getInitialExpandedNoteIds(): ReadonlySet<string> {
    const ids = new Set<string>();
    for (const exp of this.profile()?.experience ?? []) {
      if (exp.isCurrent && this.hasArchitecturalNotes(exp)) {
        this.autoExpandedNoteIds.add(exp.id);
        ids.add(exp.id);
      }
    }
    return ids;
  }

  getSummary(exp: ProfileExperience): string {
    const curated = exp.summary?.trim();
    if (curated) return curated;
    return exp.description ? this.getFirstParagraph(exp.description) : '';
  }

  getHighlights(exp: ProfileExperience): string[] {
    if (Array.isArray(exp.highlights)) {
      return exp.highlights;
    }
    return exp.description ? this.getAchievements(exp.description) : [];
  }

  getSortedSkills(skills: readonly string[]): string[] {
    return sortSkillsByPriority(skills);
  }

  getVisibleSkills(exp: ProfileExperience): string[] {
    const sorted = this.getSortedSkills(exp.skills);
    return this.isExpanded(exp.id) || this.isPrinting()
      ? sorted
      : sorted.slice(0, INITIAL_VISIBLE_SKILLS);
  }

  getHiddenSkillsCount(exp: ProfileExperience): number {
    return Math.max(0, exp.skills.length - INITIAL_VISIBLE_SKILLS);
  }

  getAchievements(description: string): string[] {
    return getAchievements(description);
  }

  getFirstParagraph(description: string): string {
    return getFirstParagraph(description);
  }

  selectStage(stage: CareerStageFilter): void {
    this.activeStage.set(stage);
    const total = this.profile()?.experience?.length ?? 0;
    const visible = this.visibleExperiences().length;
    this.filterStatusAnnouncement.set(this.buildFilterAnnouncement(stage, total, visible));
  }

  jumpToTake(expId: string): void {
    const experiences = this.profile()?.experience ?? [];
    const target = experiences.find((exp) => exp.id === expId);
    if (!target) return;

    this.activeTakeId.set(expId);

    const currentStage = this.activeStage();
    const needsReset = currentStage !== 'all' && resolveCareerStage(target) !== currentStage;
    if (needsReset) {
      this.activeStage.set('all');
      this.filterStatusAnnouncement.set(this.buildFilterAnnouncement('all', experiences.length));
    }

    const behavior: ScrollBehavior = this.shouldUseInstantScroll() ? 'instant' : 'smooth';
    const elementId = `experience-item-${expId}`;

    if (!needsReset) {
      const existing = this.document.getElementById(elementId);
      if (existing) {
        this.scrollAndFocusExperienceItem(existing, behavior);
        return;
      }
    }

    afterNextRender(
      () => {
        const targetEl = this.document.getElementById(elementId);
        if (targetEl) {
          this.scrollAndFocusExperienceItem(targetEl, behavior);
        }
      },
      { injector: this.injector }
    );
  }

  getExperienceNumber(expId: string): number {
    return this.experienceIndexById().get(expId) ?? 1;
  }

  private buildFilterAnnouncement(
    stage: CareerStageFilter,
    totalCount: number,
    visibleCount = totalCount
  ): string {
    const expCopy = this.copy().experience;
    if (stage === 'all') {
      return `${expCopy.filterStatusAllPrefix}${totalCount}${expCopy.filterStatusRolesSuffix}`;
    }
    const stageLabel = this.getStageDisplayLabel(stage);
    return `${expCopy.filterStatusStagePrefix}${visibleCount}${expCopy.filterStatusStageMiddle}${totalCount}${expCopy.filterStatusRolesSuffix} — ${stageLabel}`;
  }

  private getStageDisplayLabel(stage: CareerStage): string {
    const expCopy = this.copy().experience;
    switch (stage) {
      case 'architecture':
        return expCopy.stageArchitectureLabel;
      case 'engineering':
        return expCopy.stageEngineeringLabel;
      case 'foundations':
        return expCopy.stageFoundationsLabel;
    }
  }

  private shouldUseInstantScroll(): boolean {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return prefersReducedMotion || Boolean(this.viewModeService.effectsPaused?.());
  }

  private scrollAndFocusExperienceItem(element: HTMLElement, behavior: ScrollBehavior): void {
    if (typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ behavior, block: 'start' });
    }
    if (!element.hasAttribute('tabindex')) {
      element.setAttribute('tabindex', '-1');
    }
    if (typeof element.focus === 'function') {
      element.focus({ preventScroll: true });
    }
  }

  formatFrameNumber(n: number): string {
    return n.toString().padStart(2, '0');
  }
}
