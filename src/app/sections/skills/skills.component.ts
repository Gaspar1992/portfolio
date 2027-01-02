import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  Injector,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  DEFAULT_ROLE_FOCUS,
  getRoleFocusLabel,
  getRoleSkillPriorityIndex,
  isPrioritySkillForRoleFocus,
  KeyboardNavigationService,
  LocaleService,
  type ProfileCertification,
  type ProfileExperience,
  type ProfileProject,
  ProfileService,
  type ProfileSkill,
  RoleLensService,
} from '@core';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import {
  compareExpertSkills,
  compareHeadlinerSkills,
  formatSkillDisplayLabel,
  markHeadliners,
  normalizeSkillName,
  resolveSkillEvidenceKeys,
  type SkillScoreCandidate,
} from '@core/utils/profile-curation.mjs';
import { resolveSkillSlug } from '@core/utils/skill-slug';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';
import {
  SectionAsyncStateComponent,
  type SectionAsyncStateMode,
} from '@shared/ui/section-async-state/section-async-state.component';
import { type SkillEvidence, SkillEvidencePanelComponent } from './skill-evidence-panel.component';
import { SkillMarqueeStylesComponent } from './skill-marquee-styles.component';

// Años recientes para considerar una skill "expert" aunque ya no esté en la experiencia actual
const EXPERT_RECENCY_YEARS = 3;

interface SkillExperienceStats {
  /** Nº de experiencias donde aparece la skill */
  count: number;
  /** Suma de duración (en años) de las experiencias donde aparece */
  totalYears: number;
  /** Último año de uso */
  lastYear: number;
  /** Aparece en la experiencia actual (isCurrent:true) */
  isCurrent: boolean;
}

type SkillGroup = 'headliners' | 'expert' | 'additional';
type SkillWithStats = SkillScoreCandidate;

function parseValidYear(dateStr: string | null | undefined): number | null {
  if (!dateStr || typeof dateStr !== 'string' || !dateStr.trim()) {
    return null;
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getUTCFullYear();
}

function buildSkillExperienceIndex(
  experiences: ProfileExperience[],
  currentYear: number
): Map<string, SkillExperienceStats> {
  const index = new Map<string, SkillExperienceStats>();

  for (const exp of experiences) {
    if (exp.skills.length === 0) continue;

    const start = parseValidYear(exp.startDate);
    const end = exp.endDate?.trim() ? parseValidYear(exp.endDate) : currentYear;
    const hasValidDates = start !== null && end !== null;
    const duration = hasValidDates ? Math.max(1, end - start) : 0;
    const yearValue = hasValidDates ? end : 0;

    const normalizedSkills = new Set<string>();
    for (const skillName of exp.skills) {
      normalizedSkills.add(normalizeSkillName(skillName));
    }

    for (const normalized of normalizedSkills) {
      const existing = index.get(normalized);
      if (existing) {
        existing.count += 1;
        existing.totalYears += duration;
        existing.lastYear = Math.max(existing.lastYear, yearValue);
        existing.isCurrent = existing.isCurrent || exp.isCurrent;
      } else {
        index.set(normalized, {
          count: 1,
          totalYears: duration,
          lastYear: yearValue,
          isCurrent: exp.isCurrent,
        });
      }
    }
  }

  return index;
}

function buildSkillEvidenceIndex(
  experiences: ProfileExperience[],
  projects: ProfileProject[],
  certifications: ProfileCertification[]
): Map<string, SkillEvidence> {
  const index = new Map<string, SkillEvidence>();

  const getOrCreate = (normalized: string): SkillEvidence => {
    let entry = index.get(normalized);
    if (!entry) {
      entry = { experiences: [], projects: [], certifications: [] };
      index.set(normalized, entry);
    }
    return entry;
  };

  for (const exp of experiences) {
    if (exp.skills.length === 0) continue;
    const seen = new Set<string>();
    for (const skillName of exp.skills) {
      for (const key of resolveSkillEvidenceKeys(skillName)) {
        if (seen.has(key)) continue;
        seen.add(key);
        getOrCreate(key).experiences.push(exp);
      }
    }
  }

  for (const project of projects) {
    const projectTags = [...(project.technologies ?? []), ...(project.relatedSkills ?? [])];
    if (projectTags.length === 0) continue;
    const seen = new Set<string>();
    for (const tag of projectTags) {
      for (const key of resolveSkillEvidenceKeys(tag)) {
        if (seen.has(key)) continue;
        seen.add(key);
        getOrCreate(key).projects.push(project);
      }
    }
  }

  for (const cert of certifications) {
    const certSkills = cert.relatedSkills ?? [];
    if (certSkills.length === 0) continue;
    const seen = new Set<string>();
    for (const skillName of certSkills) {
      for (const key of resolveSkillEvidenceKeys(skillName)) {
        if (seen.has(key)) continue;
        seen.add(key);
        getOrCreate(key).certifications.push(cert);
      }
    }
  }

  return index;
}

function scoreSkill(
  skill: ProfileSkill,
  experienceIndex: ReadonlyMap<string, SkillExperienceStats>,
  currentYear: number
): SkillWithStats {
  const stats = experienceIndex.get(normalizeSkillName(skill.name));
  const count = stats?.count ?? 0;
  const totalYears = stats?.totalYears ?? 0;
  const lastYear = stats?.lastYear ?? 0;
  const isCurrent = stats?.isCurrent ?? false;

  const hasEvidence = stats !== undefined;
  const isExpert = hasEvidence
    ? isCurrent || lastYear >= currentYear - EXPERT_RECENCY_YEARS
    : skill.expert;

  return {
    name: skill.name,
    count,
    totalYears,
    lastYear,
    isCurrent,
    isExpert,
    isHeadliner: false,
  };
}

@Component({
  selector: 'app-skills',
  imports: [
    SectionAsyncStateComponent,
    SectionCopyLinkComponent,
    SkillEvidencePanelComponent,
    SkillMarqueeStylesComponent,
  ],
  template: `
    <app-skill-marquee-styles />
    <section
      class="section-transition skills-section"
      id="skills"
      aria-labelledby="skills-title"
      role="region"
      (keydown.escape)="onSectionEscape($event)"
      data-testid="skills-section">
      <div class="container">
        <p
          class="sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-testid="skills-evidence-status">{{ evidenceStatusMessage() }}</p>
        @if (hasActiveRoleLens()) {
          <p
            class="skills-role-lens deco-kicker deco-kicker--accent text-center"
            data-testid="skills-role-lens-badge"
          >
            {{ copy().skills.roleLensPriorityPrefix }}{{ activeRoleLabel() }}
          </p>
        }
        <div class="section-heading-row">
          <h2 class="text-center" id="skills-title">{{ copy().skills.title }}</h2>
          <app-section-copy-link
            sectionId="skills"
            [sectionLabel]="copy().skills.title" />
        </div>

        <div class="divider-deco mb-6" aria-hidden="true">
          <div class="divider-icon">
            <span aria-hidden="true">⚙</span>
          </div>
        </div>

        <app-section-async-state
          [mode]="asyncStateMode()"
          [sectionTitle]="copy().skills.title"
          [retrying]="isLoading()"
          variant="default"
          focusTargetId="skills-title"
          (retry)="retryLoad()"
        />

        @if (asyncStateMode() !== 'error' && asyncStateMode() !== 'loading') {
        <!-- Leading Roles (Podio) -->
        @if (headlinerSkills().length > 0) {
          <div class="skills-group skills-group-headliners">
            <h3 class="skills-subtitle skills-subtitle-headliners">
              <span class="subtitle-line" aria-hidden="true"></span>
              <span class="subtitle-text">{{ copy().skills.leadingRoles }}</span>
              <span class="subtitle-line" aria-hidden="true"></span>
            </h3>
            <ul
              class="skills-grid skills-headliners deco-list"
              [attr.aria-label]="copy().skills.leadingAriaLabel"
              data-testid="headliner-skills-list">
              @for (skill of headlinerSkills(); track skill.name) {
                <li
                  class="skill-item"
                  data-testid="skill-item-headliner">
                  <button
                    type="button"
                    class="skill-marquee headliner skill-btn"
                    [id]="getSkillButtonId(skill.name)"
                    [class.is-selected]="isSkillSelected(skill.name)"
                    [class.is-role-priority]="isRolePrioritySkill(skill.name)"
                    [attr.aria-expanded]="isSkillSelected(skill.name)"
                    [attr.aria-controls]="isSkillSelected(skill.name) ? 'skill-evidence-panel' : null"
                    (click)="toggleSkill(skill.name, 'headliners')"
                    data-testid="skill-btn-headliner">
                    <span class="skill-name">{{ formatSkillLabel(skill.name) }}</span>
                    <span class="skill-meta">{{ skill.totalYears }}+ {{ copy().skills.yrsLabel }} · {{ skill.count }} {{ skill.count === 1 ? copy().skills.roleSingular : copy().skills.rolePlural }}</span>
                  </button>
                </li>
              }
            </ul>

            @if (selectedSkillGroup() === 'headliners') {
              @if (selectedSkillName(); as skillName) {
                <app-skill-evidence-panel
                  [skillName]="skillName"
                  [evidence]="selectedEvidence()"
                  (panelClose)="closeEvidencePanel(true)"
                  (experienceSelect)="navigateToExperience($event)"
                  (viewAllExperiences)="navigateToAllExperiences()"
                  (projectSelect)="navigateToProject($event)"
                  (viewAllProjects)="navigateToAllProjects()"
                  (certificationSelect)="navigateToCertification($event)"
                  (viewAllCertifications)="navigateToAllCertifications()" />
              }
            }
          </div>
        }

        <!-- Core Expertise -->
        @if (expertSkills().length > 0) {
          <div class="skills-group skills-group-expert">
            <h3 class="skills-subtitle">
              <span class="subtitle-line" aria-hidden="true"></span>
              <span class="subtitle-text">{{ copy().skills.starring }}</span>
              <span class="subtitle-line" aria-hidden="true"></span>
            </h3>
            <ul class="skills-grid deco-list" [attr.aria-label]="copy().skills.starringAriaLabel" data-testid="skills-list">
              @for (skill of expertSkills(); track skill.name) {
                <li class="skill-item" data-testid="skill-item-expert">
                  <button
                    type="button"
                    class="skill-marquee skill-btn"
                    [id]="getSkillButtonId(skill.name)"
                    [class.is-selected]="isSkillSelected(skill.name)"
                    [class.is-role-priority]="isRolePrioritySkill(skill.name)"
                    [attr.aria-expanded]="isSkillSelected(skill.name)"
                    [attr.aria-controls]="isSkillSelected(skill.name) ? 'skill-evidence-panel' : null"
                    (click)="toggleSkill(skill.name, 'expert')"
                    data-testid="skill-btn-expert">
                    <span class="skill-name">{{ formatSkillLabel(skill.name) }}</span>
                    @if (skill.totalYears > 0) {
                      <span class="skill-years">{{ skill.totalYears }}{{ copy().skills.yearShort }}</span>
                    }
                  </button>
                </li>
              }
            </ul>

            @if (selectedSkillGroup() === 'expert') {
              @if (selectedSkillName(); as skillName) {
                <app-skill-evidence-panel
                  [skillName]="skillName"
                  [evidence]="selectedEvidence()"
                  (panelClose)="closeEvidencePanel(true)"
                  (experienceSelect)="navigateToExperience($event)"
                  (viewAllExperiences)="navigateToAllExperiences()"
                  (projectSelect)="navigateToProject($event)"
                  (viewAllProjects)="navigateToAllProjects()"
                  (certificationSelect)="navigateToCertification($event)"
                  (viewAllCertifications)="navigateToAllCertifications()" />
              }
            }
          </div>
        }

        <!-- Additional Capabilities -->
        @if (additionalSkills().length > 0) {
          <div class="skills-group skills-group-additional">
            <h3 class="skills-subtitle">
              <span class="subtitle-line" aria-hidden="true"></span>
              <span class="subtitle-text">{{ copy().skills.alsoFeaturing }}</span>
              <span class="subtitle-line" aria-hidden="true"></span>
            </h3>
            <ul class="skills-grid skills-additional deco-list" [attr.aria-label]="copy().skills.additionalAriaLabel" data-testid="additional-skills-list">
              @for (skill of additionalSkills(); track skill.name) {
                <li class="skill-item" data-testid="skill-item">
                  <button
                    type="button"
                    class="skill-marquee skill-btn"
                    [id]="getSkillButtonId(skill.name)"
                    [class.is-selected]="isSkillSelected(skill.name)"
                    [class.is-role-priority]="isRolePrioritySkill(skill.name)"
                    [attr.aria-expanded]="isSkillSelected(skill.name)"
                    [attr.aria-controls]="isSkillSelected(skill.name) ? 'skill-evidence-panel' : null"
                    (click)="toggleSkill(skill.name, 'additional')"
                    data-testid="skill-btn-additional">
                    <span class="skill-name">{{ formatSkillLabel(skill.name) }}</span>
                  </button>
                </li>
              }
            </ul>

            @if (selectedSkillGroup() === 'additional') {
              @if (selectedSkillName(); as skillName) {
                <app-skill-evidence-panel
                  [skillName]="skillName"
                  [evidence]="selectedEvidence()"
                  (panelClose)="closeEvidencePanel(true)"
                  (experienceSelect)="navigateToExperience($event)"
                  (viewAllExperiences)="navigateToAllExperiences()"
                  (projectSelect)="navigateToProject($event)"
                  (viewAllProjects)="navigateToAllProjects()"
                  (certificationSelect)="navigateToCertification($event)"
                  (viewAllCertifications)="navigateToAllCertifications()" />
              }
            }
          </div>
        }
        }
      </div>
    </section>
  `,
  styles: [
    `
    :host { --g: var(--color-gold); }

    .skills-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.5rem; }
    .skill-item { display: flex; min-width: 0; max-width: 100%; }

    .skill-btn {
      width: 100%; cursor: pointer; font: inherit;
      &.is-role-priority:not(.is-selected) { border-color: var(--border-control-gold-strong); box-shadow: inset 0 2px 0 var(--accent-gold); }
      &.is-selected { border-color: var(--accent-gold-strong); border-top: 4px solid var(--ink-primary); box-shadow: 0 8px 20px color-mix(in srgb, var(--g), transparent 72%); }
    }
    .skills-role-lens { margin-bottom: 0.45rem; }

    .skills-group { margin-bottom: 3.5rem; &:last-child { margin-bottom: 0; } }

    .skills-subtitle {
      display: flex; align-items: center; justify-content: center; gap: clamp(0.5rem, 3vw, 1.5rem);
      margin-bottom: 2.5rem; font: 0.8rem var(--font-display); letter-spacing: 0.35em; color: var(--color-bronze); text-align: center;
    }

    .subtitle-line { flex: 1 1 80px; max-width: 80px; min-width: 16px; height: 1px; background: linear-gradient(90deg, transparent, var(--g), transparent); }

    .skills-group:not(.skills-group-headliners) {
      .skills-grid { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.75rem; }
      .skill-marquee { min-height: auto; &.is-selected { border-top-width: 3px; } }
    }

    .skills-group-expert .skill-marquee {
      padding: 0.6rem 1.1rem; flex-direction: row; flex-wrap: wrap; gap: 0.45rem;
      background: color-mix(in srgb, var(--color-white), var(--color-cream-light) 30%);
      box-shadow: inset 0 0 15px color-mix(in srgb, var(--g), transparent 95%);
      &::before { border: 1px solid; opacity: 0.3; }
      &:hover { box-shadow: 0 10px 25px color-mix(in srgb, var(--g), transparent 85%); }
      &.is-selected { background: var(--accent-gold-fill); color: var(--ink-on-accent); .skill-years { color: inherit; } }
    }

    .skill-years, .skill-meta { z-index: 1; }
    .skill-years { font: 0.7rem var(--font-display); color: var(--color-gold-text); letter-spacing: 0.05em; }

    .skills-group-additional { opacity: 0.92; }
    .skills-additional { gap: 0.5rem; }
    .skills-additional .skill-marquee {
      padding: 0.4rem 0.85rem; background: 0; border-color: var(--border-control-gold);
      &::before { display: none; }
      .skill-name { color: var(--color-text-muted); font-size: 0.78rem; font-weight: 500; }
      &.is-selected { background: var(--surface-elevated); .skill-name { color: var(--ink-primary); } }
    }

    @media (max-width: 1024px), (pointer: coarse) {
      .skills-group:not(.skills-group-headliners) .skill-marquee { min-width: 44px; min-height: 44px; }
      .skills-additional .skill-marquee { padding: 0.55rem 0.95rem; }
    }

    .skills-group-headliners { margin-bottom: 3rem; .subtitle-line { flex-basis: 120px; max-width: 120px; } }
    .skills-subtitle-headliners { color: var(--color-gold-text); font-size: 0.9rem; letter-spacing: 0.45em; .subtitle-text { padding-left: 0.45em; } }
    .skills-headliners { grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); max-width: 1000px; margin: 0 auto; }

    .headliner {
      padding-bottom: 2.4rem;
      &.is-selected { border-top-color: var(--color-gold-light); box-shadow: 0 10px 26px color-mix(in srgb, var(--g), transparent 65%); }
    }

    .skill-meta { font-size: 0.72rem; letter-spacing: 0.08em; color: var(--color-bronze-on-dark); margin-top: 0.35rem; max-width: 100%; overflow-wrap: anywhere; }

    @container section-container (max-width: 720px) {
      .skills-grid, .skills-headliners { grid-template-columns: 1fr; }
      .skills-headliners { gap: 1.25rem; }
    }

    @container section-container (max-width: 480px) {
      .skills-subtitle { letter-spacing: 0.22em; .subtitle-text { padding-left: 0.22em; } }
    }
    `,
  ],
})
export class SkillsComponent {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly highlightService = inject(SectionHighlightService);
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly localeService = inject(LocaleService);
  private readonly profileService = inject(ProfileService);
  private readonly roleLensService = inject(RoleLensService);
  private readonly evidencePanel = viewChild(SkillEvidencePanelComponent);
  readonly roleFocus = this.roleLensService.roleFocus;
  readonly hasActiveRoleLens = this.roleLensService.hasActiveLens;
  readonly activeRoleLabel = computed(() =>
    getRoleFocusLabel(this.roleFocus(), this.localeService.locale())
  );

  private statusAnnounceTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private lastHashSection: string | null = null;
  private lastHashSubPath: string | null = null;

  profile = this.profileService.profile;
  readonly copy = this.localeService.copy;
  readonly isLoading = computed(() => this.profileService.isLoading?.() ?? false);
  readonly error = computed(() => this.profileService.error?.() ?? null);
  readonly localeSwitchError = computed(() => this.profileService.localeSwitchError?.() ?? null);
  readonly asyncStateMode = computed<SectionAsyncStateMode>(() => {
    if (this.profile() === null && this.error()) return 'error';
    if (this.profile() === null && this.isLoading()) return 'loading';
    if (this.localeSwitchError()) return 'locale-error';
    return 'idle';
  });

  private readonly currentYear = new Date().getFullYear();

  readonly selectedSkillName = signal<string | null>(null);
  readonly selectedSkillGroup = signal<SkillGroup | null>(null);
  readonly evidenceStatusMessage = signal('');

  constructor() {
    if (this.profileService.requestFullProfile) {
      this.profileService.requestFullProfile();
    } else {
      void this.profileService.ensureFullProfileLoaded?.().catch(() => undefined);
    }
    this.destroyRef.onDestroy(() => {
      this.clearStatusAnnounceTimer();
    });

    effect(() => {
      const request = this.highlightService.pendingSkillSelection();
      const headliners = this.headlinerSkills();
      const experts = this.expertSkills();
      const additionals = this.additionalSkills();
      if (!request || headliners.length + experts.length + additionals.length === 0) {
        return;
      }

      const targetKeys = new Set(resolveSkillEvidenceKeys(request.skillName));
      const matchInGroup = (
        list: readonly SkillWithStats[],
        group: SkillGroup
      ): { name: string; group: SkillGroup } | null => {
        const found = list.find((skill) =>
          resolveSkillEvidenceKeys(skill.name).some((key) => targetKeys.has(key))
        );
        return found ? { name: found.name, group } : null;
      };

      const matched =
        matchInGroup(headliners, 'headliners') ??
        matchInGroup(experts, 'expert') ??
        matchInGroup(additionals, 'additional');

      untracked(() => {
        this.highlightService.clearPendingSkillSelection();
        if (!matched) return;

        this.selectedSkillName.set(matched.name);
        this.selectedSkillGroup.set(matched.group);
        this.syncSkillHash(matched.name);
        this.announceEvidenceOpened(matched.name);
        this.schedulePanelFocus({ scrollIntoView: true });
      });
    });

    effect(() => {
      const section = this.keyboardNav.activeHashSection?.();
      const subPath = this.keyboardNav.activeHashSubPath?.();
      const headliners = this.headlinerSkills();
      const experts = this.expertSkills();
      const additionals = this.additionalSkills();

      const wasSameSectionWithSubPath =
        this.lastHashSection === 'skills' && this.lastHashSubPath !== null;
      this.lastHashSection = section ?? null;
      this.lastHashSubPath = subPath ?? null;

      if (section !== 'skills') {
        return;
      }

      if (headliners.length + experts.length + additionals.length === 0) {
        return;
      }

      if (!subPath) {
        if (wasSameSectionWithSubPath) {
          untracked(() => {
            if (this.highlightService.pendingSkillSelection()) return;
            if (this.selectedSkillName() !== null) {
              this.selectedSkillName.set(null);
              this.selectedSkillGroup.set(null);
            }
          });
        }
        return;
      }

      const normalizedSlug = resolveSkillSlug(subPath);
      if (!normalizedSlug) return;

      const matchBySlug = (
        list: readonly SkillWithStats[],
        group: SkillGroup
      ): { name: string; group: SkillGroup } | null => {
        const found = list.find(
          (skill) =>
            resolveSkillSlug(skill.name) === normalizedSlug ||
            resolveSkillEvidenceKeys(skill.name).some(
              (key) => resolveSkillSlug(key) === normalizedSlug
            )
        );
        return found ? { name: found.name, group } : null;
      };

      const matched =
        matchBySlug(headliners, 'headliners') ??
        matchBySlug(experts, 'expert') ??
        matchBySlug(additionals, 'additional');

      if (!matched) return;

      untracked(() => {
        if (
          this.selectedSkillName() === matched.name &&
          this.selectedSkillGroup() === matched.group
        ) {
          return;
        }
        this.selectedSkillName.set(matched.name);
        this.selectedSkillGroup.set(matched.group);
        this.announceEvidenceOpened(matched.name);
      });
    });
  }

  private readonly scoredSkills = computed<SkillWithStats[]>(() => {
    const data = this.profile();
    if (!data) return [];
    const experienceIndex = buildSkillExperienceIndex(data.experience, this.currentYear);
    const scored = data.skills.map((skill) => scoreSkill(skill, experienceIndex, this.currentYear));
    return markHeadliners(scored);
  });

  private readonly evidenceIndex = computed<Map<string, SkillEvidence>>(() => {
    const data = this.profile();
    if (!data) return new Map();
    return buildSkillEvidenceIndex(data.experience, data.projects, data.certifications ?? []);
  });

  readonly selectedEvidence = computed<SkillEvidence>(() => {
    const name = this.selectedSkillName();
    if (!name) return { experiences: [], projects: [], certifications: [] };
    return (
      this.evidenceIndex().get(normalizeSkillName(name)) ?? {
        experiences: [],
        projects: [],
        certifications: [],
      }
    );
  });

  readonly headlinerSkills = computed<SkillWithStats[]>(() =>
    this.prioritizeSkillsForRole(
      this.scoredSkills()
        .filter((s) => s.isHeadliner)
        .sort(compareHeadlinerSkills)
    )
  );

  readonly expertSkills = computed<SkillWithStats[]>(() =>
    this.prioritizeSkillsForRole(
      this.scoredSkills()
        .filter((s) => s.isExpert && !s.isHeadliner)
        .sort(compareExpertSkills)
    )
  );

  readonly additionalSkills = computed<SkillWithStats[]>(() =>
    this.prioritizeSkillsForRole(this.scoredSkills().filter((s) => !s.isExpert))
  );

  isRolePrioritySkill(skillName: string): boolean {
    return this.hasActiveRoleLens() && isPrioritySkillForRoleFocus(skillName, this.roleFocus());
  }

  private prioritizeSkillsForRole(skills: SkillWithStats[]): SkillWithStats[] {
    const focus = this.roleFocus();
    if (focus === DEFAULT_ROLE_FOCUS || skills.length <= 1) {
      return skills;
    }

    return [...skills].sort((a, b) => {
      const idxA = getRoleSkillPriorityIndex(a.name, focus);
      const idxB = getRoleSkillPriorityIndex(b.name, focus);
      if (idxA === -1 && idxB === -1) return 0;
      if (idxA === -1) return 1;
      if (idxB === -1) return -1;
      return idxA - idxB;
    });
  }

  isSkillSelected(skillName: string): boolean {
    return this.selectedSkillName() === skillName;
  }

  retryLoad(): void {
    void this.profileService.retryLoad?.();
  }

  toggleSkill(skillName: string, group: SkillGroup): void {
    if (this.selectedSkillName() === skillName) {
      this.closeEvidencePanel(false);
      return;
    }
    this.selectedSkillName.set(skillName);
    this.selectedSkillGroup.set(group);
    this.syncSkillHash(skillName);
    this.announceEvidenceOpened(skillName);
    this.schedulePanelFocus();
  }

  onSectionEscape(event: Event): void {
    if (!this.selectedSkillName()) {
      return;
    }
    event.stopPropagation();
    this.closeEvidencePanel(true);
  }

  closeEvidencePanel(restoreFocus: boolean): void {
    const previouslySelected = this.selectedSkillName();
    if (!previouslySelected) {
      return;
    }

    this.selectedSkillName.set(null);
    this.selectedSkillGroup.set(null);
    this.syncSkillHash(null);

    const { statusClosedPrefix, statusClosedSuffix } = this.copy().skillEvidence;
    const displayLabel = this.formatSkillLabel(previouslySelected);
    this.announceStatus(`${statusClosedPrefix}${displayLabel}${statusClosedSuffix}`);

    if (restoreFocus) {
      const trigger = this.document.getElementById(this.getSkillButtonId(previouslySelected));
      trigger?.focus();
    }
  }

  private syncSkillHash(skillName: string | null): void {
    const slug = skillName ? resolveSkillSlug(skillName) || null : null;
    if (typeof this.keyboardNav.setSectionHashState === 'function') {
      this.keyboardNav.setSectionHashState('skills', slug, null, 'replace');
    } else {
      this.keyboardNav.setSectionSubHash?.('skills', slug);
    }
  }

  formatSkillLabel(skillName: string): string {
    return formatSkillDisplayLabel(skillName, this.localeService.locale());
  }

  getSkillButtonId(skillName: string): string {
    const slug = resolveSkillSlug(skillName);
    return `skill-btn-${slug || 'item'}`;
  }

  getEvidenceForSkill(skillName: string): SkillEvidence {
    return (
      this.evidenceIndex().get(normalizeSkillName(skillName)) ?? {
        experiences: [],
        projects: [],
        certifications: [],
      }
    );
  }

  navigateToExperience(experienceId: string): void {
    const skillName = this.selectedSkillName() ?? undefined;
    this.highlightService.highlightAndNavigate({
      section: 'experience',
      itemIds: [experienceId],
      focusItemId: experienceId,
      skillName,
    });
  }

  navigateToAllExperiences(): void {
    const experiences = this.selectedEvidence().experiences;
    if (experiences.length === 0) return;
    this.highlightService.highlightAndNavigate({
      section: 'experience',
      itemIds: experiences.map((exp) => exp.id),
      focusItemId: experiences[0].id,
      skillName: this.selectedSkillName() ?? undefined,
    });
  }

  navigateToProject(projectId: string): void {
    const skillName = this.selectedSkillName() ?? undefined;
    this.highlightService.highlightAndNavigate({
      section: 'projects',
      itemIds: [projectId],
      focusItemId: projectId,
      skillName,
    });
  }

  navigateToAllProjects(): void {
    const projects = this.selectedEvidence().projects;
    if (projects.length === 0) return;
    this.highlightService.highlightAndNavigate({
      section: 'projects',
      itemIds: projects.map((project) => project.id),
      focusItemId: projects[0].id,
      skillName: this.selectedSkillName() ?? undefined,
    });
  }

  navigateToCertification(certificationId: string): void {
    const skillName = this.selectedSkillName() ?? undefined;
    this.highlightService.highlightAndNavigate({
      section: 'certifications',
      itemIds: [certificationId],
      focusItemId: certificationId,
      skillName,
    });
  }

  navigateToAllCertifications(): void {
    const certifications = this.selectedEvidence().certifications;
    if (certifications.length === 0) return;
    this.highlightService.highlightAndNavigate({
      section: 'certifications',
      itemIds: certifications.map((cert) => cert.id),
      focusItemId: certifications[0].id,
      skillName: this.selectedSkillName() ?? undefined,
    });
  }

  private announceEvidenceOpened(skillName: string): void {
    const evidence = this.getEvidenceForSkill(skillName);
    const { skills, skillEvidence } = this.copy();
    const roleCount = evidence.experiences.length;
    const projectCount = evidence.projects.length;
    const certCount = evidence.certifications.length;

    const displayLabel = this.formatSkillLabel(skillName);

    if (roleCount === 0 && projectCount === 0 && certCount === 0) {
      this.announceStatus(
        `${skillEvidence.emptyPrefix}${displayLabel}${skillEvidence.emptySuffix}`
      );
      return;
    }

    const parts: string[] = [];
    if (roleCount > 0) {
      parts.push(`${roleCount} ${roleCount === 1 ? skills.roleSingular : skills.rolePlural}`);
    }
    if (projectCount > 0) {
      parts.push(
        `${projectCount} ${
          projectCount === 1
            ? skillEvidence.statusProjectSingular
            : skillEvidence.statusProjectPlural
        }`
      );
    }
    if (certCount > 0) {
      parts.push(
        `${certCount} ${
          certCount === 1
            ? skillEvidence.statusCertificationSingular
            : skillEvidence.statusCertificationPlural
        }`
      );
    }

    const summary =
      parts.length > 2
        ? `${parts.slice(0, -1).join(', ')}${skillEvidence.statusAndSeparator}${parts[parts.length - 1]}`
        : parts.join(skillEvidence.statusAndSeparator);

    this.announceStatus(`${skillEvidence.statusShowingPrefix}${displayLabel}: ${summary}.`);
  }

  private announceStatus(message: string): void {
    this.clearStatusAnnounceTimer();

    if (this.evidenceStatusMessage() === message) {
      this.evidenceStatusMessage.set('');
      this.statusAnnounceTimeoutId = setTimeout(() => {
        this.statusAnnounceTimeoutId = null;
        this.evidenceStatusMessage.set(message);
      }, 0);
      return;
    }

    this.evidenceStatusMessage.set(message);
  }

  private clearStatusAnnounceTimer(): void {
    if (this.statusAnnounceTimeoutId !== null) {
      clearTimeout(this.statusAnnounceTimeoutId);
      this.statusAnnounceTimeoutId = null;
    }
  }

  private schedulePanelFocus(options?: { scrollIntoView?: boolean }): void {
    const requestedSkill = this.selectedSkillName();
    if (!requestedSkill) {
      return;
    }

    afterNextRender(
      () => {
        if (this.selectedSkillName() !== requestedSkill) {
          return;
        }
        const panelEl = this.document.getElementById('skill-evidence-panel');
        if (options?.scrollIntoView && panelEl && typeof panelEl.scrollIntoView === 'function') {
          const behavior: ScrollBehavior = this.prefersReducedMotion() ? 'instant' : 'smooth';
          panelEl.scrollIntoView({ behavior, block: 'nearest' });
        }

        const panelComponent = this.evidencePanel();
        if (panelComponent) {
          panelComponent.focusPanel({ preventScroll: options?.scrollIntoView ?? false });
        } else if (panelEl && typeof panelEl.focus === 'function') {
          panelEl.focus({ preventScroll: options?.scrollIntoView ?? false });
        }
      },
      { injector: this.injector }
    );
  }

  private prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /**
   * Compat API: expone expert = headliners + starring (lo que el usuario percibe como "expert")
   */
  getExpertSkills(): SkillWithStats[] {
    return [...this.headlinerSkills(), ...this.expertSkills()];
  }

  /**
   * Compat API: skills que ya no se consideran expert (legacy)
   */
  getAdditionalSkills(): SkillWithStats[] {
    return this.additionalSkills();
  }
}
