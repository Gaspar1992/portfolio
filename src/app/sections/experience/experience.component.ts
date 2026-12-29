import { Component, computed, effect, inject, signal } from '@angular/core';
import { LocaleService, type ProfileExperience, type ProfileProject, ProfileService } from '@core';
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
import { SectionAsyncStateComponent } from '@shared/ui/section-async-state/section-async-state.component';

const INITIAL_VISIBLE_SKILLS = 5;

@Component({
  selector: 'app-experience',
  imports: [
    DateRangePipe,
    DisclosurePanelComponent,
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

        @if (profile() === null && error()) {
          <app-section-async-state
            mode="error"
            [sectionTitle]="copy().experience.title"
            [retrying]="isLoading()"
            variant="tall"
            (retry)="retryLoad()"
          />
        } @else if (profile() === null && isLoading()) {
          <app-section-async-state
            mode="loading"
            [sectionTitle]="copy().experience.title"
            variant="tall"
          />
        } @else {
          @if (localeSwitchError()) {
            <app-section-async-state
              mode="locale-error"
              [sectionTitle]="copy().experience.title"
              [retrying]="isLoading()"
              (retry)="retryLoad()"
            />
          }
        <div class="film-reel" aria-hidden="true">
          <span class="reel-label reel-label--left">KODAK · SAFETY FILM · 5247</span>
          <span class="reel-label reel-label--right">★ PORTFOLIO ★ 35MM ★</span>
        </div>

        <ul class="film-strip timeline" role="list" [attr.aria-label]="copy().experience.timelineAriaLabel" data-testid="experience-timeline">
          @for (exp of profile()?.experience; track exp.id; let i = $index) {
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
                    <span class="slate-take" aria-hidden="true">{{ copy().experience.takeLabel }} {{ formatFrameNumber(i + 1) }}</span>
                    @if (exp.isCurrent) {
                      <span class="slate-headliner-badge" data-testid="experience-current-badge">
                        {{ copy().experience.currentRoleBadge }}
                      </span>
                    }
                  </div>
                  <span class="slate-scene" aria-hidden="true">{{ copy().experience.sceneLabel }} {{ profile()?.experience?.length }}-{{ formatFrameNumber(i + 1) }}</span>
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
                      <ul class="timeline-achievements" role="list" [attr.aria-label]="copy().experience.achievementsAriaLabel">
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
                      [expanded]="isNotesExpanded(exp.id)"
                      (expandedChange)="setNotesExpanded(exp.id, $event)">
                      <div class="directors-cut-rows">
                        @if (exp.scope) {
                          <p class="directors-cut-row" data-testid="experience-scope">
                            <span class="directors-cut-label">{{ copy().experience.scopeLabel }}</span>
                            <span>{{ exp.scope }}</span>
                          </p>
                        }
                        @if (exp.impact) {
                          <p class="directors-cut-row" data-testid="experience-impact">
                            <span class="directors-cut-label">{{ copy().experience.impactLabel }}</span>
                            <span>{{ exp.impact }}</span>
                          </p>
                        }
                      </div>
                    </app-disclosure-panel>
                  }

                  @if (getRelatedProjects(exp); as relatedProjects) {
                    @if (relatedProjects.length > 0) {
                      <div class="related-productions" data-testid="experience-related-projects">
                        <span class="related-productions-label">
                          {{
                            relatedProjects.length === 1
                              ? copy().experience.relatedProductionSingular
                              : copy().experience.relatedProductionsLabel
                          }}
                        </span>
                        <ul
                          class="related-productions-list"
                          role="list"
                          [attr.aria-label]="copy().experience.relatedProductionsAriaLabel">
                          @for (project of relatedProjects; track project.id) {
                            <li class="related-production-item">
                              <button
                                type="button"
                                class="related-production-chip"
                                [attr.aria-label]="
                                  copy().experience.openRelatedProjectAriaPrefix +
                                  project.name +
                                  copy().experience.openRelatedProjectAriaSuffix
                                "
                                (click)="openRelatedProject(project)"
                                data-testid="experience-related-project-chip">
                                <span>{{ project.name }}</span>
                                <span class="chip-arrow" aria-hidden="true">→</span>
                              </button>
                            </li>
                          }
                        </ul>
                      </div>
                    }
                  }

                  @if (exp.skills.length > 0) {
                    <ul
                      class="timeline-tags"
                      [id]="'exp-skills-' + exp.id"
                      role="list"
                      [attr.aria-label]="copy().experience.technologiesAriaLabel">
                      @for (skill of getVisibleSkills(exp); track skill) {
                        <li class="timeline-tag-item">
                          <button
                            type="button"
                            class="tag-deco experience-skill-btn"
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
    .timeline-list-item {
      margin-block-end: 1.5rem;
      &:last-child { margin-block-end: 0; }
    }

    .reel-frame {
      position: relative;
      transition: transform var(--transition-normal), box-shadow var(--transition-normal);
      &:hover { transform: scale(1.01); }

      &.is-highlighted {
        outline: 3px solid var(--accent-gold);
        outline-offset: 4px;
        box-shadow: 0 0 0 6px color-mix(in srgb, var(--accent-gold), transparent 72%);
      }
    }

    .tag-deco.is-skill-match {
      background: var(--accent-gold-fill);
      color: var(--ink-on-accent);
      border-color: var(--accent-gold-strong);
    }

    @media (prefers-reduced-motion: no-preference) {
      @supports ((animation-timeline: view()) and (animation-range: entry)) {
        .reel-frame {
          animation: filmReveal linear both;
          animation-timeline: view();
          animation-range: entry 5% cover 25%;
        }
      }
    }

    @keyframes filmReveal {
      0% { opacity: 0; transform: translateY(24px) scale(0.96); }
      40% { opacity: 0.85; }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }

    .frame-slate {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.35rem 0.8rem;
      background: linear-gradient(135deg, var(--color-black) 50%, var(--color-cream) 50%) 0 0 / 0.6rem 0.6rem;
      border: 2px solid var(--color-gold);
      border-block-end: none;
      font: 0.7rem/1.2 var(--font-display);
      letter-spacing: 0.2em;
      color: var(--color-on-dark);
      text-shadow: 1px 1px 0 var(--color-black);
    }

    .slate-take, .slate-scene {
      background: rgba(13, 13, 13, 0.85);
      padding: 0.1rem 0.5rem;
      border: 1px solid var(--color-gold-light);
    }

    .frame-card {
      position: relative;
      border: 2px solid var(--color-gold);
      border-block-start: none;
      background: var(--color-cream);
      padding: 1.5rem;
      box-shadow: inset 0 0 0 4px var(--color-cream-dark), inset 0 0 0 5px var(--color-gold);

      &::before, &::after {
        content: '';
        position: absolute;
        inset: auto;
        inset-block-start: 50%;
        width: 0.7rem;
        height: 0.7rem;
        aspect-ratio: 1;
        background: var(--color-gold);
        border: 2px solid var(--color-black);
        transform: translateY(-50%) rotate(45deg);
      }

      &::before { inset-inline-start: -1.2rem; }
      &::after { inset-inline-end: -1.2rem; }
    }

    .timeline-header {
      margin-block-end: 1rem;
      padding-block-end: 0.75rem;
      border-block-end: 1px dashed var(--color-gold-dark);
      h3 { margin-block-end: 0.25rem; }
    }

    .timeline-company, .timeline-date {
      display: block;
      font-family: var(--font-display);
    }

    .timeline-company {
      font-size: 0.9rem;
      color: var(--color-gold-text);
      letter-spacing: 0.1em;
    }

    .timeline-date {
      font-size: 0.8rem;
      color: var(--color-bronze);
      margin-block-start: 0.25rem;
    }

    .timeline-achievements {
      list-style: none;
      margin-block: 1rem;
      padding: 0;

      li {
        position: relative;
        padding-inline-start: 1.5rem;
        margin-block-end: 0.5rem;
        font-size: 0.95rem;

        &::before {
          content: '▸';
          position: absolute;
          inset-inline-start: 0;
          color: var(--color-gold);
        }
      }
    }

    .directors-cut-disclosure {
      margin-block: 1rem;
    }

    .directors-cut-rows {
      display: grid;
      gap: 0.45rem;
    }

    .directors-cut-row {
      margin: 0;
      font-size: 0.9rem;
      line-height: 1.5;
      color: var(--color-text);
    }

    .directors-cut-label {
      font: 600 0.7rem / 1 var(--font-display);
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--color-gold-text);
      margin-inline-end: 0.5rem;
    }

    .timeline-tags {
      list-style: none;
      margin: 1rem 0 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
    }

    .slate-left {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.65rem;
    }

    .slate-headliner-badge {
      display: inline-flex;
      align-items: center;
      padding: 0.14rem 0.55rem;
      background: var(--accent-gold-fill);
      color: var(--ink-on-accent);
      border: 1px solid var(--accent-gold-strong);
      font-family: var(--font-display);
      font-size: 0.56rem;
      font-weight: 700;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      line-height: 1.25;
    }

    .reel-frame.is-current .frame-card {
      border-inline-start: 3px solid var(--accent-gold-strong);
    }

    .related-productions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.55rem 0.75rem;
      margin-block-start: 0.9rem;
      padding-block-start: 0.75rem;
      border-block-start: 1px dashed color-mix(in srgb, var(--accent-gold), transparent 55%);
    }

    .related-productions-label {
      font-family: var(--font-display);
      font-size: 0.62rem;
      font-weight: 600;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--color-gold-text);
    }

    .related-productions-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;
    }

    .related-production-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      min-height: 44px;
      padding: 0.4rem 0.75rem;
      background: color-mix(in srgb, var(--accent-gold), transparent 90%);
      color: var(--color-text);
      border: 1px solid var(--accent-gold-strong);
      font-family: var(--font-display);
      font-size: 0.64rem;
      font-weight: 600;
      letter-spacing: 0.1em;
      text-transform: uppercase;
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

      &:focus-visible {
        outline: 2px solid var(--accent-gold-strong);
        outline-offset: 2px;
      }

      &:hover .chip-arrow,
      &:focus-visible .chip-arrow {
        transform: translateX(2px);
      }
    }

    .chip-arrow,
    .tag-arrow {
      font-size: 0.72rem;
      line-height: 1;
      transition:
        transform var(--transition-fast),
        opacity var(--transition-fast);
    }

    .timeline-tag-item {
      display: inline-flex;
    }

    .experience-skill-btn {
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

    .experience-skill-btn .tag-arrow {
      opacity: 0.72;
    }

    @container section-container (max-width: 720px) {
      .frame-card {
        padding: 1rem;
        &::before, &::after { display: none; }
      }

      .related-productions {
        flex-direction: column;
        align-items: flex-start;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .reel-frame, .reel-frame:hover {
        transform: none;
        transition: none;
        animation: none;
        opacity: 1;
      }
    }
    `,
  ],
})
export class ExperienceComponent {
  private readonly highlightService = inject(SectionHighlightService);
  private readonly localeService = inject(LocaleService);
  private readonly profileService = inject(ProfileService);
  readonly copy = this.localeService.copy;
  profile = this.profileService.profile;
  readonly isLoading = computed(() => this.profileService.isLoading?.() ?? false);
  readonly error = computed(() => this.profileService.error?.() ?? null);
  readonly localeSwitchError = computed(() => this.profileService.localeSwitchError?.() ?? null);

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
      const activeSkill = this.highlightService.activeSkillName();
      if (highlighted.size === 0 || !activeSkill) return;

      const normalizedTarget = normalizeSkillName(activeSkill);
      const experiences = this.profile()?.experience ?? [];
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
    return this.isExpanded(exp.id) ? sorted : sorted.slice(0, INITIAL_VISIBLE_SKILLS);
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
