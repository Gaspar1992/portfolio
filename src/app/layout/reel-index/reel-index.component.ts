import {
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  KeyboardNavigationService,
  LocaleService,
  mergeProjectWithBlueprint,
  PlaybillDossierService,
  type ProfileProject,
  type ProfileProjectDecision,
  ProfileService,
  resolveProjectSlug,
  type Section,
  ViewModeService,
} from '@core';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import { isFeaturedProject } from '@core/utils/profile-curation.mjs';
import { formatSkillDisplayLabel } from '@core/utils/skill-display-labels.mjs';
import { ModalDialogComponent } from '@shared/ui/modal-dialog/modal-dialog.component';

export interface ReelIndexFeaturedSkill {
  readonly key: string;
  readonly label: string;
  readonly optionId: string;
  readonly testId: string;
  readonly searchText: string;
}

export interface ReelIndexReelItem {
  readonly section: Section;
  readonly index: number;
  readonly number: string;
  readonly optionId: string;
  readonly searchText: string;
}

export interface ReelIndexProjectItem {
  readonly project: ProfileProject;
  readonly isVault: boolean;
  readonly optionId: string;
  readonly searchText: string;
}

export interface ReelIndexDecisionItem {
  readonly project: ProfileProject;
  readonly decision: ProfileProjectDecision;
  readonly optionId: string;
  readonly testId: string;
  readonly searchText: string;
}

export type ReelIndexQuickActionId = 'playbill' | 'theme' | 'locale' | 'mode';

export interface ReelIndexQuickAction {
  readonly id: ReelIndexQuickActionId;
  readonly label: string;
  readonly optionId: string;
  readonly searchText: string;
}

type PaletteOption =
  | { readonly optionId: string; readonly kind: 'reel'; readonly index: number }
  | { readonly optionId: string; readonly kind: 'project'; readonly project: ProfileProject }
  | {
      readonly optionId: string;
      readonly kind: 'decision';
      readonly project: ProfileProject;
      readonly decision: ProfileProjectDecision;
    }
  | { readonly optionId: string; readonly kind: 'skill'; readonly skillKey: string }
  | {
      readonly optionId: string;
      readonly kind: 'action';
      readonly actionId: ReelIndexQuickActionId;
    };

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function matchesTokens(haystack: string, tokens: readonly string[]): boolean {
  for (const token of tokens) {
    if (!haystack.includes(token)) {
      return false;
    }
  }
  return true;
}

@Component({
  selector: 'app-reel-index',
  imports: [ModalDialogComponent],
  templateUrl: './reel-index.component.html',
  styleUrl: './reel-index.component.scss',
})
export class ReelIndexComponent {
  private readonly document = inject(DOCUMENT);
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly profileService = inject(ProfileService);
  private readonly sectionHighlight = inject(SectionHighlightService);
  private readonly localeService = inject(LocaleService);
  private readonly playbillService = inject(PlaybillDossierService);
  private readonly viewModeService = inject(ViewModeService);
  private readonly modalDialog = viewChild(ModalDialogComponent);
  readonly copy = this.localeService.copy;

  readonly triggerElement = input<HTMLElement | null>(null);

  readonly isOpen = computed(() => this.keyboardNav.isReelIndexOpen?.() ?? false);
  readonly restoreFocusOnClose = signal(true);
  readonly searchQuery = signal('');
  readonly activeOptionIndex = signal(-1);

  readonly queryTokens = computed<readonly string[]>(() => {
    const normalized = normalizeSearchText(this.searchQuery());
    return normalized ? normalized.split(/\s+/) : [];
  });
  readonly hasSearchQuery = computed(() => this.queryTokens().length > 0);

  readonly sections = computed(() => this.keyboardNav.getAllSections());
  readonly currentSectionIndex = this.keyboardNav.currentSectionIndex;
  readonly totalReelsFormatted = computed(() => this.formatReelNumber(this.sections().length));

  readonly profile = computed(() => this.profileService.profile?.() ?? null);
  readonly profileError = computed(() => this.profileService.error?.() ?? null);
  readonly isProfileLoading = computed(() => this.profileService.isLoading?.() ?? false);
  readonly localeSwitchError = computed(() => this.profileService.localeSwitchError?.() ?? null);

  readonly featuredProjects = computed<ProfileProject[]>(() => {
    const projects = this.profile()?.projects ?? [];
    return projects.filter((project) => isFeaturedProject(project));
  });

  readonly vaultProjects = computed<ProfileProject[]>(() => {
    const projects = this.profile()?.projects ?? [];
    return projects.filter((project) => project.featured === false);
  });

  readonly allReels = computed<readonly ReelIndexReelItem[]>(() =>
    this.sections().map((section, index) => {
      const number = this.formatReelNumber(index + 1);
      return {
        section,
        index,
        number,
        optionId: `reel-opt-reel-${section.id}`,
        searchText: normalizeSearchText(`${number} ${section.label} ${section.id}`),
      };
    })
  );

  readonly filteredReels = computed<readonly ReelIndexReelItem[]>(() => {
    const tokens = this.queryTokens();
    const items = this.allReels();
    return tokens.length === 0
      ? items
      : items.filter((item) => matchesTokens(item.searchText, tokens));
  });

  private readonly allFeaturedProjectItems = computed<readonly ReelIndexProjectItem[]>(() =>
    this.featuredProjects().map((project) => ({
      project,
      isVault: false,
      optionId: `reel-opt-project-${project.id}`,
      searchText: normalizeSearchText(
        [
          project.name,
          project.slug ?? '',
          project.category ?? '',
          project.badge ?? '',
          project.description ?? '',
          ...(project.technologies ?? []),
        ].join(' ')
      ),
    }))
  );

  private readonly allVaultProjectItems = computed<readonly ReelIndexProjectItem[]>(() =>
    this.vaultProjects().map((project) => ({
      project,
      isVault: true,
      optionId: `reel-opt-project-${project.id}`,
      searchText: normalizeSearchText(
        [
          project.name,
          project.slug ?? '',
          project.category ?? '',
          project.badge ?? '',
          project.description ?? '',
          'vault archive archivo',
          ...(project.technologies ?? []),
        ].join(' ')
      ),
    }))
  );

  readonly filteredFeaturedProjects = computed<readonly ReelIndexProjectItem[]>(() => {
    const tokens = this.queryTokens();
    const items = this.allFeaturedProjectItems();
    return tokens.length === 0
      ? items
      : items.filter((item) => matchesTokens(item.searchText, tokens));
  });

  readonly filteredVaultProjects = computed<readonly ReelIndexProjectItem[]>(() => {
    const tokens = this.queryTokens();
    const items = this.allVaultProjectItems();
    return tokens.length === 0
      ? items
      : items.filter((item) => matchesTokens(item.searchText, tokens));
  });

  private readonly activeProjectBlueprints = computed(() => {
    const blueprints = this.profileService.projectBlueprints?.() ?? null;
    if (!blueprints) {
      return null;
    }
    const blueprintsLocale = this.profileService.loadedBlueprintsLocale?.() ?? null;
    const profileLocale = this.profileService.loadedLocale?.() ?? null;
    if (blueprintsLocale !== null && profileLocale !== null && blueprintsLocale !== profileLocale) {
      return null;
    }
    return blueprints;
  });

  readonly allDecisions = computed<readonly ReelIndexDecisionItem[]>(() => {
    const projects = this.profile()?.projects ?? [];
    const blueprints = this.activeProjectBlueprints();
    const items: ReelIndexDecisionItem[] = [];
    for (const rawProject of projects) {
      const project = mergeProjectWithBlueprint(rawProject, blueprints);
      for (const decision of project.decisions ?? []) {
        const safeId = `${project.id}-${decision.id}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
        items.push({
          project,
          decision,
          optionId: `reel-opt-adr-${safeId}`,
          testId: `reel-index-adr-${safeId}`,
          searchText: normalizeSearchText(
            [
              decision.code,
              decision.title,
              decision.decision,
              decision.context,
              decision.tradeoff,
              project.name,
              'adr architecture decision arquitectura',
            ].join(' ')
          ),
        });
      }
    }
    return items;
  });

  readonly filteredDecisions = computed<readonly ReelIndexDecisionItem[]>(() => {
    const tokens = this.queryTokens();
    const items = this.allDecisions();
    return tokens.length === 0
      ? items
      : items.filter((item) => matchesTokens(item.searchText, tokens));
  });

  readonly featuredSkills = computed<readonly ReelIndexFeaturedSkill[]>(() => {
    const locale = this.localeService.locale();
    const skills = this.profileService.shell()?.featuredSkills ?? [];
    return skills
      .map((skill) => skill.trim())
      .filter((skill) => skill.length > 0)
      .map((key) => {
        const label = formatSkillDisplayLabel(key, locale);
        const slug = key.toLowerCase().replaceAll(' ', '-');
        return {
          key,
          label,
          optionId: `reel-opt-skill-${slug.replace(/[^a-z0-9-]+/g, '-')}`,
          testId: `reel-index-skill-${slug}`,
          searchText: normalizeSearchText(`${key} ${label}`),
        };
      })
      .filter((item) => item.label.length > 0);
  });

  private readonly allCatalogSkills = computed<readonly ReelIndexFeaturedSkill[]>(() => {
    const locale = this.localeService.locale();
    const featured = this.featuredSkills();
    const seen = new Set(featured.map((item) => normalizeSearchText(item.key)));
    const combined: ReelIndexFeaturedSkill[] = [...featured];

    for (const skill of this.profile()?.skills ?? []) {
      const key = skill.name?.trim();
      if (!key) continue;
      const norm = normalizeSearchText(key);
      if (seen.has(norm)) continue;
      seen.add(norm);
      const label = formatSkillDisplayLabel(key, locale);
      if (!label) continue;
      const slug = key.toLowerCase().replaceAll(' ', '-');
      combined.push({
        key,
        label,
        optionId: `reel-opt-skill-${slug.replace(/[^a-z0-9-]+/g, '-')}`,
        testId: `reel-index-skill-${slug}`,
        searchText: normalizeSearchText(`${key} ${label}`),
      });
    }
    return combined;
  });

  readonly filteredSkills = computed<readonly ReelIndexFeaturedSkill[]>(() => {
    const tokens = this.queryTokens();
    if (tokens.length === 0) {
      return this.featuredSkills();
    }
    return this.allCatalogSkills().filter((item) => matchesTokens(item.searchText, tokens));
  });

  readonly quickActions = computed<readonly ReelIndexQuickAction[]>(() => {
    const c = this.copy().reelIndex;
    const isNoir = this.viewModeService.isNoir();
    const isSpanish = this.localeService.locale() === 'es';
    const isCinema = this.viewModeService.isCinema();
    const actions: ReelIndexQuickAction[] = [
      {
        id: 'playbill',
        label: c.actionOpenPlaybill,
        optionId: 'reel-opt-action-playbill',
        searchText: normalizeSearchText(
          `${c.actionOpenPlaybill} playbill cv resume dossier pdf recruiter brief`
        ),
      },
      {
        id: 'theme',
        label: isNoir ? c.actionSwitchToSepia : c.actionSwitchToNoir,
        optionId: 'reel-opt-action-theme',
        searchText: normalizeSearchText(
          `${isNoir ? c.actionSwitchToSepia : c.actionSwitchToNoir} theme tema film noir sepia dark light`
        ),
      },
      {
        id: 'locale',
        label: isSpanish ? c.actionSwitchToEnglish : c.actionSwitchToSpanish,
        optionId: 'reel-opt-action-locale',
        searchText: normalizeSearchText(
          `${isSpanish ? c.actionSwitchToEnglish : c.actionSwitchToSpanish} language idioma english espanol spanish en es`
        ),
      },
    ];

    if (this.viewModeService.isDesktop()) {
      actions.push({
        id: 'mode',
        label: isCinema ? c.actionSwitchToClassic : c.actionSwitchToCinema,
        optionId: 'reel-opt-action-mode',
        searchText: normalizeSearchText(
          `${isCinema ? c.actionSwitchToClassic : c.actionSwitchToCinema} mode modo cinema cine classic clasico`
        ),
      });
    }

    return actions;
  });

  readonly filteredQuickActions = computed<readonly ReelIndexQuickAction[]>(() => {
    const tokens = this.queryTokens();
    const items = this.quickActions();
    return tokens.length === 0
      ? items
      : items.filter((item) => matchesTokens(item.searchText, tokens));
  });

  readonly allVisibleOptions = computed<readonly PaletteOption[]>(() => {
    const options: PaletteOption[] = [];
    for (const item of this.filteredReels()) {
      options.push({ optionId: item.optionId, kind: 'reel', index: item.index });
    }
    for (const item of this.filteredFeaturedProjects()) {
      options.push({ optionId: item.optionId, kind: 'project', project: item.project });
    }
    for (const item of this.filteredVaultProjects()) {
      options.push({ optionId: item.optionId, kind: 'project', project: item.project });
    }
    for (const item of this.filteredDecisions()) {
      options.push({
        optionId: item.optionId,
        kind: 'decision',
        project: item.project,
        decision: item.decision,
      });
    }
    for (const item of this.filteredSkills()) {
      options.push({ optionId: item.optionId, kind: 'skill', skillKey: item.key });
    }
    for (const item of this.filteredQuickActions()) {
      options.push({ optionId: item.optionId, kind: 'action', actionId: item.id });
    }
    return options;
  });

  readonly totalMatches = computed(() => this.allVisibleOptions().length);

  readonly activeOptionId = computed<string | null>(() => {
    const options = this.allVisibleOptions();
    const index = this.activeOptionIndex();
    if (index < 0 || index >= options.length) {
      return null;
    }
    return options[index].optionId;
  });

  readonly matchCountLabel = computed(() => {
    const count = this.totalMatches();
    const c = this.copy().reelIndex;
    return `${count} ${count === 1 ? c.matchSingular : c.matchPlural}`;
  });

  readonly searchStatusMessage = computed(() => {
    if (!this.isOpen() || !this.hasSearchQuery()) {
      return '';
    }
    const count = this.totalMatches();
    const c = this.copy().reelIndex;
    if (count === 0) {
      return `${c.noMatchesPrefix} "${this.searchQuery().trim()}"`;
    }
    return this.matchCountLabel();
  });

  readonly productionsStatusMessage = computed(() => {
    if (!this.isOpen()) {
      return '';
    }
    if (this.featuredProjects().length > 0) {
      return this.isProfileLoading() ? this.copy().reelIndex.loadingProductions : '';
    }
    if (this.profile() === null && this.profileError()) {
      return this.isProfileLoading() ? this.copy().reelIndex.loadingProductions : '';
    }
    if (this.profile() !== null && this.featuredProjects().length === 0) {
      return this.copy().reelIndex.emptyProductions;
    }
    return this.copy().reelIndex.loadingProductions;
  });

  readonly showProductionsGroup = computed(() => {
    if (this.hasSearchQuery()) {
      return this.filteredFeaturedProjects().length > 0 || this.filteredVaultProjects().length > 0;
    }
    return true;
  });

  readonly hasLeftColumnContent = computed(
    () =>
      this.filteredReels().length > 0 ||
      this.showProductionsGroup() ||
      this.filteredDecisions().length > 0
  );

  readonly hasRightColumnContent = computed(
    () => this.filteredSkills().length > 0 || this.filteredQuickActions().length > 0
  );

  constructor() {
    effect(() => {
      if (!this.isOpen()) {
        untracked(() => {
          this.searchQuery.set('');
          this.activeOptionIndex.set(-1);
        });
        return;
      }
      untracked(() => {
        this.restoreFocusOnClose.set(true);
        void this.profileService.ensureFullProfileLoaded?.().catch(() => {
          // Failure is recorded in ProfileService.error() for inline recovery UI
        });
        void this.profileService.ensureProjectBlueprintsLoaded?.().catch(() => {
          // Blueprints can retry when projects section mounts
        });
      });
    });

    effect(() => {
      const count = this.allVisibleOptions().length;
      const hasQuery = this.hasSearchQuery();
      untracked(() => {
        if (count === 0) {
          this.activeOptionIndex.set(-1);
        } else if (hasQuery) {
          const current = this.activeOptionIndex();
          if (current < 0 || current >= count) {
            this.activeOptionIndex.set(0);
          }
        } else if (this.activeOptionIndex() >= count) {
          this.activeOptionIndex.set(-1);
        }
      });
    });
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    this.searchQuery.set(value);
    this.activeOptionIndex.set(value.trim().length > 0 ? 0 : -1);
  }

  onSearchKeydown(event: KeyboardEvent): void {
    const options = this.allVisibleOptions();
    const count = options.length;

    if (event.key === 'ArrowDown') {
      if (count === 0) return;
      event.preventDefault();
      const next = (this.activeOptionIndex() + 1) % count;
      this.activeOptionIndex.set(next);
      this.scrollOptionIntoView(options[next].optionId);
      return;
    }

    if (event.key === 'ArrowUp') {
      if (count === 0) return;
      event.preventDefault();
      const current = this.activeOptionIndex();
      const next = current <= 0 ? count - 1 : current - 1;
      this.activeOptionIndex.set(next);
      this.scrollOptionIntoView(options[next].optionId);
      return;
    }

    if (event.key === 'Home') {
      if (count === 0) return;
      event.preventDefault();
      this.activeOptionIndex.set(0);
      this.scrollOptionIntoView(options[0].optionId);
      return;
    }

    if (event.key === 'End') {
      if (count === 0) return;
      event.preventDefault();
      this.activeOptionIndex.set(count - 1);
      this.scrollOptionIntoView(options[count - 1].optionId);
      return;
    }

    if (event.key === 'Enter') {
      if (count === 0) return;
      const idx = this.activeOptionIndex();
      const resolvedIndex = idx >= 0 && idx < count ? idx : this.hasSearchQuery() ? 0 : -1;
      if (resolvedIndex === -1) return;
      event.preventDefault();
      this.activateOption(options[resolvedIndex]);
    }
  }

  private scrollOptionIntoView(optionId: string): void {
    const el = this.document?.getElementById?.(optionId);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }

  private activateOption(option: PaletteOption): void {
    switch (option.kind) {
      case 'reel':
        this.selectReel(option.index);
        break;
      case 'project':
        this.selectProject(option.project);
        break;
      case 'decision':
        this.selectDecision(option.project, option.decision);
        break;
      case 'skill':
        this.selectSkill(option.skillKey);
        break;
      case 'action':
        this.selectQuickAction(option.actionId);
        break;
    }
  }

  retryLoad(): void {
    this.focusProductionsHeading();
    void this.profileService.retryLoad?.();
  }

  private focusProductionsHeading(): void {
    const target = this.document.getElementById('reel-index-productions-heading');
    if (!target) {
      return;
    }
    if (!target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
    }
    if (typeof target.focus === 'function') {
      target.focus({ preventScroll: true });
    }
  }

  protected formatReelNumber(reel: number): string {
    return String(reel).padStart(2, '0');
  }

  prefetchSection(sectionId: string): void {
    this.keyboardNav.requestSectionPrefetch?.(sectionId);
  }

  close(): void {
    this.keyboardNav.closeReelIndex?.();
  }

  private closeForNavigation(navigate: () => void): void {
    this.restoreFocusOnClose.set(false);
    this.keyboardNav.closeReelIndex?.();
    this.modalDialog()?.closeImmediately(true);
    navigate();
  }

  selectReel(index: number): void {
    this.closeForNavigation(() => {
      this.keyboardNav.navigateToSection(index);
    });
  }

  selectProject(project: ProfileProject): void {
    this.closeForNavigation(() => {
      this.sectionHighlight.highlightAndNavigate({
        section: 'projects',
        itemIds: [project.id],
        focusItemId: project.id,
        subPath: project.slug ?? resolveProjectSlug(project),
      });
    });
  }

  selectDecision(project: ProfileProject, decision: ProfileProjectDecision): void {
    this.closeForNavigation(() => {
      this.sectionHighlight.highlightAndNavigate({
        section: 'projects',
        itemIds: [project.id],
        focusItemId: project.id,
        subPath: project.slug ?? resolveProjectSlug(project),
        params: {
          adr: decision.code,
          layer: decision.layerId ?? null,
        },
      });
    });
  }

  selectSkill(skillName: string): void {
    this.closeForNavigation(() => {
      this.sectionHighlight.selectSkillAndNavigate(skillName);
    });
  }

  selectQuickAction(actionId: ReelIndexQuickActionId): void {
    if (actionId === 'playbill') {
      const trigger = this.triggerElement();
      this.closeForNavigation(() => {
        this.playbillService.open({ tab: 'brief', trigger });
      });
      return;
    }

    this.restoreFocusOnClose.set(true);
    this.keyboardNav.closeReelIndex?.();
    if (actionId === 'theme') {
      this.viewModeService.toggleTheme();
    } else if (actionId === 'locale') {
      this.localeService.setLocale(this.localeService.locale() === 'es' ? 'en' : 'es');
    } else if (actionId === 'mode') {
      this.viewModeService.toggleMode();
    }
  }
}
