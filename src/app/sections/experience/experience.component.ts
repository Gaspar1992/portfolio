import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {
  LocaleService,
  PrintLifecycleService,
  type ProfileExperience,
  type ProfileProject,
  ProfileService,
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
import { DisclosurePanelComponent } from '@shared/ui/disclosure-panel/disclosure-panel.component';
import {
  SectionAsyncStateComponent,
  type SectionAsyncStateMode,
} from '@shared/ui/section-async-state/section-async-state.component';
import { ExperienceRelatedProjectsComponent } from './experience-related-projects.component';

const INITIAL_VISIBLE_SKILLS = 5;

interface ExperienceBaseModel {
  readonly exp: ProfileExperience;
  readonly frameNumber: string;
  readonly summary: string;
  readonly highlights: readonly string[];
  readonly hasArchitecturalNotes: boolean;
  readonly relatedProjects: readonly ProfileProject[];
  readonly sortedSkills: readonly string[];
  readonly normalizedSkills: readonly string[];
  readonly hiddenSkillsCount: number;
}

interface ExperienceLocalizedSkill {
  readonly name: string;
  readonly normalized: string;
  readonly label: string;
}

interface ExperienceSkillViewModel {
  readonly name: string;
  readonly label: string;
  readonly isMatch: boolean;
  readonly ariaLabel: string;
}

interface ExperienceViewModel {
  readonly exp: ProfileExperience;
  readonly frameNumber: string;
  readonly summary: string;
  readonly highlights: readonly string[];
  readonly hasArchitecturalNotes: boolean;
  readonly relatedProjects: readonly ProfileProject[];
  readonly hiddenSkillsCount: number;
  readonly isHighlighted: boolean;
  readonly isSkillsExpanded: boolean;
  readonly notesExpanded: boolean;
  readonly visibleSkills: readonly ExperienceSkillViewModel[];
  readonly toggleAriaLabel: string;
  readonly toggleText: string;
}

@Component({
  selector: 'app-experience',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DateRangePipe,
    DisclosurePanelComponent,
    ExperienceRelatedProjectsComponent,
    SectionAsyncStateComponent,
    SectionCopyLinkComponent,
  ],
  template: `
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
        <div class="film-reel" aria-hidden="true">
          <span class="reel-label reel-label--left">KODAK · SAFETY FILM · 5247</span>
          <span class="reel-label reel-label--right">★ PORTFOLIO ★ 35MM ★</span>
        </div>

        <ul class="film-strip timeline" role="list" [attr.aria-label]="copy().experience.timelineAriaLabel" data-testid="experience-timeline">
          @for (item of experienceViewModels(); track item.exp.id) {
            @let exp = item.exp;
            <li class="timeline-list-item">
              <article 
                class="reel-frame timeline-item" 
                [id]="'experience-item-' + exp.id"
                [class.is-current]="exp.isCurrent"
                [class.is-highlighted]="item.isHighlighted"
                [attr.tabindex]="item.isHighlighted ? -1 : null"
                [attr.aria-label]="exp.title + copy().experience.atConnector + exp.company" 
                data-testid="experience-item">
                <div class="frame-slate">
                  <div class="slate-left">
                    <span class="slate-take" aria-hidden="true">{{ copy().experience.takeLabel }} {{ item.frameNumber }}</span>
                    @if (exp.isCurrent) {
                      <span class="slate-headliner-badge" data-testid="experience-current-badge">
                        {{ copy().experience.currentRoleBadge }}
                      </span>
                    }
                  </div>
                  <span class="slate-scene" aria-hidden="true">{{ copy().experience.sceneLabel }} {{ experienceViewModels().length }}-{{ item.frameNumber }}</span>
                </div>
                <div class="card-deco frame-card timeline-card">
                  <header class="timeline-header">
                    <h3 data-testid="experience-title">{{ exp.title }}</h3>
                    <span class="timeline-company" data-testid="experience-company">{{ exp.company }}</span>
                    <time class="timeline-date" [attr.datetime]="exp.startDate" data-testid="experience-date">
                      {{ exp.startDate | dateRange:exp.endDate:exp.isCurrent }}
                    </time>
                  </header>
                  
                  @if (item.summary) {
                    <p class="timeline-description" data-testid="experience-summary">
                      {{ item.summary }}
                    </p>
                  }

                  @if (item.highlights.length > 0) {
                    <ul class="timeline-achievements deco-list" role="list" [attr.aria-label]="copy().experience.achievementsAriaLabel">
                      @for (achievement of item.highlights; track achievement) {
                        <li>{{ achievement }}</li>
                      }
                    </ul>
                  }

                  @if (item.hasArchitecturalNotes) {
                    <app-disclosure-panel
                      class="directors-cut-disclosure"
                      [label]="copy().experience.directorsCutLabel"
                      [toggleId]="'exp-notes-toggle-' + exp.id"
                      [panelId]="'exp-notes-' + exp.id"
                      containerTestId="experience-notes"
                      toggleTestId="experience-notes-toggle"
                      panelTestId="experience-notes-panel"
                      [expanded]="item.notesExpanded"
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

                  @if (item.relatedProjects.length > 0) {
                    <app-experience-related-projects
                      [projects]="item.relatedProjects"
                      (projectSelect)="openRelatedProject($event)" />
                  }

                  @if (exp.skills.length > 0) {
                    <ul
                      class="timeline-tags deco-list"
                      [id]="'exp-skills-' + exp.id"
                      role="list"
                      [attr.aria-label]="copy().experience.technologiesAriaLabel">
                      @for (skill of item.visibleSkills; track skill.name) {
                        <li class="timeline-tag-item">
                          <button
                            type="button"
                            class="tag-deco experience-skill-btn deco-skill-btn"
                            [class.is-skill-match]="skill.isMatch"
                            [attr.aria-label]="skill.ariaLabel"
                            (click)="selectSkill(skill.name)"
                            data-testid="experience-skill-tag">
                            <span class="tag-label">{{ skill.label }}</span>
                            <span class="tag-arrow" aria-hidden="true">→</span>
                          </button>
                        </li>
                      }
                      @if (item.hiddenSkillsCount > 0) {
                        <li class="tag-toggle-item">
                          <button
                            type="button"
                            class="tag-deco tag-deco--toggle"
                            [attr.aria-expanded]="item.isSkillsExpanded"
                            [attr.aria-controls]="'exp-skills-' + exp.id"
                            [attr.aria-label]="item.toggleAriaLabel"
                            (click)="toggleSkills(exp.id)"
                            data-testid="experience-skills-toggle">
                            {{ item.toggleText }}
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
    :host { --g: var(--color-gold); --ag: var(--accent-gold); --ags: var(--accent-gold-strong); }

    .timeline-list-item { margin-bottom: 1.5rem; &:last-child { margin-bottom: 0; } }

    .reel-frame {
      position: relative; transition: transform var(--transition-normal), box-shadow var(--transition-normal);
      &:hover { transform: scale(1.01); }
      &.is-highlighted { outline: 3px solid var(--ag); outline-offset: 4px; box-shadow: 0 0 0 6px color-mix(in srgb, var(--ag), transparent 72%); }
      &.is-current .frame-card { border-left: 3px solid var(--ags); }
    }

    @media (prefers-reduced-motion: no-preference) {
      @supports ((animation-timeline: view()) and (animation-range: entry)) {
        .reel-frame { animation: filmReveal linear both; animation-timeline: view(); animation-range: entry 5% cover 25%; }
      }
    }

    @keyframes filmReveal { from { opacity: 0; transform: translateY(24px) scale(0.96); } 40% { opacity: 0.85; } to { opacity: 1; transform: none; } }

    .frame-card {
      position: relative; border: 2px solid var(--g); border-top: 0; background: var(--color-cream); padding: 1.5rem;
      box-shadow: inset 0 0 0 4px var(--color-cream-dark), inset 0 0 0 5px var(--g);
      &::before, &::after { content: ''; position: absolute; top: 50%; width: 0.7rem; height: 0.7rem; background: var(--g); border: 2px solid var(--color-black); transform: translateY(-50%) rotate(45deg); }
      &::before { left: -1.2rem; }
      &::after { right: -1.2rem; }
    }

    .timeline-header { margin-bottom: 1rem; padding-bottom: 0.75rem; border-bottom: 1px dashed var(--color-gold-dark); }
    .timeline-header h3 { margin-bottom: 0.25rem; }
    .timeline-company, .timeline-date { display: block; font-family: var(--font-display); }
    .timeline-company { font-size: 0.9rem; color: var(--color-gold-text); letter-spacing: 0.1em; }
    .timeline-date { font-size: 0.8rem; color: var(--color-bronze); margin-top: 0.25rem; }

    .timeline-achievements, .directors-cut-disclosure { margin: 1rem 0; }
    .timeline-achievements li { position: relative; padding-left: 1.5rem; margin-bottom: 0.5rem; font-size: 0.95rem; &::before { content: '▸'; position: absolute; left: 0; color: var(--g); } }

    .directors-cut-rows { display: grid; gap: 0.45rem; }
    .directors-cut-row { margin: 0; font-size: 0.9rem; line-height: 1.5; color: var(--color-text); }
    .directors-cut-label { font-size: 0.7rem; line-height: 1; letter-spacing: 0.16em; margin-right: 0.5rem; }

    .timeline-tags { display: flex; flex-wrap: wrap; align-items: center; margin-top: 1rem; }
    .timeline-tag-item { display: inline-flex; align-items: center; }

    .frame-slate {
      display: flex; justify-content: space-between; align-items: center; gap: 0.45rem 0.75rem; padding: 0.35rem 0.8rem;
      background: linear-gradient(135deg, var(--color-black) 50%, var(--film-slate-stripe) 50%) 0 0 / 0.6rem 0.6rem;
      border: 2px solid var(--g); border-block-end: 0; font: 0.7rem / 1.2 var(--font-display); letter-spacing: 0.2em; color: var(--color-on-dark); text-shadow: 1px 1px 0 var(--color-black);
    }
    .slate-take, .slate-scene { background: #0d0d0dd9; padding: 0.1rem 0.5rem; border: 1px solid var(--color-gold-light); white-space: nowrap; }
    .slate-left, .slate-headliner-badge { display: inline-flex; align-items: center; }
    .slate-left { flex-wrap: wrap; gap: 0.65rem; }
    .slate-headliner-badge {
      padding: 0.14rem 0.55rem; background: var(--accent-gold-fill); color: var(--ink-on-accent); border: 1px solid var(--ags);
      font: 700 0.56rem / 1.25 var(--font-display); letter-spacing: 0.18em; text-transform: uppercase;
    }

    @container section-container (max-width: 720px) {
      .frame-card { padding: 1rem; &::before, &::after { display: none; } }
      .frame-slate { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 0.45rem 0.75rem; padding: 0.45rem 0.65rem; letter-spacing: 0.14em; }
      .slate-left { display: contents; }
      .slate-take { grid-column: 1; grid-row: 1; justify-self: start; }
      .slate-scene { grid-column: 2; grid-row: 1; justify-self: end; }
      .slate-headliner-badge { grid-column: 1 / -1; grid-row: 2; justify-self: start; }
    }

    @media (prefers-reduced-motion: reduce) { .reel-frame { transform: none !important; animation: none; opacity: 1; } }
    `,
  ],
})
export class ExperienceComponent {
  private readonly highlightService = inject(SectionHighlightService);
  private readonly localeService = inject(LocaleService);
  private readonly profileService = inject(ProfileService);
  private readonly printLifecycle = inject(PrintLifecycleService);
  readonly isPrinting = this.printLifecycle.isPrinting;
  readonly copy = this.localeService.copy;
  profile = this.profileService.profile;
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

  private readonly experienceBaseModels = computed<readonly ExperienceBaseModel[]>(() => {
    const experiences = this.profile()?.experience ?? [];
    const projectsLookup = this.projectsById();

    return experiences.map((exp, index) => {
      const sortedSkills = sortSkillsByPriority(exp.skills);
      const relatedProjects: ProfileProject[] = [];
      const ids = exp.relatedProjectIds;
      if (ids && ids.length > 0) {
        for (const id of ids) {
          const project = projectsLookup.get(id);
          if (project) {
            relatedProjects.push(project);
          }
        }
      }

      return {
        exp,
        frameNumber: this.formatFrameNumber(index + 1),
        summary: this.getSummary(exp),
        highlights: this.getHighlights(exp),
        hasArchitecturalNotes: this.hasArchitecturalNotes(exp),
        relatedProjects,
        sortedSkills,
        normalizedSkills: sortedSkills.map((skill) => normalizeSkillName(skill)),
        hiddenSkillsCount: this.getHiddenSkillsCount(exp),
      };
    });
  });

  private readonly localizedSkillsByExpId = computed<
    ReadonlyMap<string, readonly ExperienceLocalizedSkill[]>
  >(() => {
    const locale = this.localeService.locale();
    const map = new Map<string, readonly ExperienceLocalizedSkill[]>();

    for (const base of this.experienceBaseModels()) {
      map.set(
        base.exp.id,
        base.sortedSkills.map((name, idx) => ({
          name,
          normalized: base.normalizedSkills[idx],
          label: formatSkillDisplayLabel(name, locale),
        }))
      );
    }

    return map;
  });

  readonly experienceViewModels = computed<readonly ExperienceViewModel[]>(() => {
    const baseModels = this.experienceBaseModels();
    const localizedSkillsMap = this.localizedSkillsByExpId();
    const expandedSkills = this.expandedExperiences();
    const expandedNotes = this.expandedNotes();
    const printing = this.isPrinting();
    const highlightedIds = this.highlightService.highlightedExperienceIds();
    const activeSkill = this.highlightService.activeSkillName();
    const normalizedActiveSkill = activeSkill ? normalizeSkillName(activeSkill) : null;
    const expCopy = this.copy().experience;

    return baseModels.map((base) => {
      const expId = base.exp.id;
      const isHighlighted = highlightedIds.has(expId);
      const isSkillsExpanded = expandedSkills.has(expId);
      const notesExpanded = expandedNotes.has(expId) || printing;
      const localizedSkills = localizedSkillsMap.get(expId) ?? [];
      const skillsToShow =
        isSkillsExpanded || printing
          ? localizedSkills
          : localizedSkills.slice(0, INITIAL_VISIBLE_SKILLS);

      const visibleSkills: ExperienceSkillViewModel[] = skillsToShow.map((skill) => ({
        name: skill.name,
        label: skill.label,
        isMatch: Boolean(
          normalizedActiveSkill && isHighlighted && skill.normalized === normalizedActiveSkill
        ),
        ariaLabel:
          expCopy.viewSkillEvidenceAriaPrefix + skill.label + expCopy.viewSkillEvidenceAriaSuffix,
      }));

      const toggleAriaLabel = isSkillsExpanded
        ? expCopy.showLessTechAriaPrefix + base.exp.title
        : expCopy.showMoreTechAriaPrefix +
          base.hiddenSkillsCount +
          expCopy.showMoreTechAriaMiddle +
          base.exp.title;

      const toggleText = isSkillsExpanded
        ? expCopy.showLess
        : `+${base.hiddenSkillsCount} ${expCopy.moreSuffix}`;

      return {
        exp: base.exp,
        frameNumber: base.frameNumber,
        summary: base.summary,
        highlights: base.highlights,
        hasArchitecturalNotes: base.hasArchitecturalNotes,
        relatedProjects: base.relatedProjects,
        hiddenSkillsCount: base.hiddenSkillsCount,
        isHighlighted,
        isSkillsExpanded,
        notesExpanded,
        visibleSkills,
        toggleAriaLabel,
        toggleText,
      };
    });
  });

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
      const activeSkill = this.highlightService.activeSkillName();
      if (highlighted.size === 0 || !activeSkill) return;

      const normalizedTarget = normalizeSkillName(activeSkill);
      const baseModels = this.experienceBaseModels();
      const toExpand: string[] = [];

      for (const base of baseModels) {
        if (!highlighted.has(base.exp.id)) continue;
        const matchIndex = base.normalizedSkills.indexOf(normalizedTarget);
        if (matchIndex >= INITIAL_VISIBLE_SKILLS) {
          toExpand.push(base.exp.id);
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

  formatFrameNumber(n: number): string {
    return n.toString().padStart(2, '0');
  }
}
