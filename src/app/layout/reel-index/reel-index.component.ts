import {
  ChangeDetectionStrategy,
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
  type ProfileProject,
  ProfileService,
} from '@core';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import { formatSkillDisplayLabel } from '@core/utils/skill-display-labels.mjs';
import { ModalDialogComponent } from '@shared/ui/modal-dialog/modal-dialog.component';

export interface ReelIndexFeaturedSkill {
  readonly key: string;
  readonly label: string;
}

@Component({
  selector: 'app-reel-index',
  changeDetection: ChangeDetectionStrategy.OnPush,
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
  private readonly modalDialog = viewChild(ModalDialogComponent);
  readonly copy = this.localeService.copy;

  readonly triggerElement = input<HTMLElement | null>(null);

  readonly isOpen = computed(() => this.keyboardNav.isReelIndexOpen?.() ?? false);
  readonly restoreFocusOnClose = signal(true);

  readonly sections = computed(() => this.keyboardNav.getAllSections());
  readonly currentSectionIndex = this.keyboardNav.currentSectionIndex;
  readonly totalReelsFormatted = computed(() => this.formatReelNumber(this.sections().length));

  readonly profile = computed(() => this.profileService.profile?.() ?? null);
  readonly profileError = computed(() => this.profileService.error?.() ?? null);
  readonly isProfileLoading = computed(() => this.profileService.isLoading?.() ?? false);
  readonly localeSwitchError = computed(() => this.profileService.localeSwitchError?.() ?? null);

  readonly featuredProjects = computed<ProfileProject[]>(() => {
    const projects = this.profile()?.projects ?? [];
    return projects.filter((project) => project.featured === true);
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

  readonly featuredSkills = computed<readonly ReelIndexFeaturedSkill[]>(() => {
    const locale = this.localeService.locale();
    const skills = this.profileService.shell()?.featuredSkills ?? [];
    return skills
      .map((skill) => skill.trim())
      .filter((skill) => skill.length > 0)
      .map((key) => ({
        key,
        label: formatSkillDisplayLabel(key, locale),
      }))
      .filter((item) => item.label.length > 0);
  });

  constructor() {
    effect(() => {
      if (!this.isOpen()) {
        return;
      }
      untracked(() => {
        this.restoreFocusOnClose.set(true);
        void this.profileService.ensureFullProfileLoaded?.().catch(() => {
          // Failure is recorded in ProfileService.error() for inline recovery UI
        });
      });
    });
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
        subPath: project.slug ?? undefined,
      });
    });
  }

  selectSkill(skillName: string): void {
    this.closeForNavigation(() => {
      this.sectionHighlight.selectSkillAndNavigate(skillName);
    });
  }
}
