import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  type LinkedInProfile,
  type Locale,
  LocaleService,
  PlaybillDossierService,
  type ProfileExperience,
  ProfileService,
  type UiCopy,
} from '@core';
import { getFirstParagraph, isFeaturedProject } from '@core/utils/profile-curation.mjs';
import { computeHeroProofMetrics } from '@core/utils/recruiter-brief';
import { formatSkillDisplayLabel } from '@core/utils/skill-display-labels.mjs';
import {
  PlaybillCvFolioComponent,
  type PlaybillExperienceHighlight,
} from './playbill-cv-folio.component';

const ES_PLAYBILL_FOLIO_FALLBACK: Pick<
  UiCopy['playbill'],
  | 'cvFolioKicker'
  | 'keySkillsHeading'
  | 'featuredProjectsHeading'
  | 'experienceHighlightsHeading'
  | 'verifiedSourceNote'
> = {
  cvFolioKicker: 'Curriculum Vitae — Edición Folio',
  keySkillsHeading: 'Competencias clave',
  featuredProjectsHeading: 'Proyectos destacados',
  experienceHighlightsHeading: 'Trayectoria reciente',
  verifiedSourceNote:
    'Generado estrictamente a partir de los datos verificados del portafolio y del manifiesto del CV.',
};

@Component({
  selector: 'app-playbill-cv-panel',
  imports: [PlaybillCvFolioComponent],
  template: `
    <app-playbill-cv-folio
      [folioCopy]="cvEditionCopy()"
      [fullName]="cvEditionProfile()?.fullName"
      [headline]="cvEditionProfile()?.headline"
      [location]="cvEditionLocation()"
      [executiveSummary]="cvEditionExecutiveSummary()"
      [proofMetrics]="cvEditionProofMetrics()"
      [featuredSkills]="cvEditionFeaturedSkills()"
      [featuredProjects]="cvEditionFeaturedProjects()"
      [recentExperience]="cvEditionRecentExperience()"
      [cvEdition]="cvEdition()"
      [selectedCvPath]="selectedCvPath()"
      [selectedDownloadLabel]="selectedDownloadLabel()"
      [isLoading]="cvEditionLoading()"
      [hasLoadError]="cvEditionError()"
      (editionSelected)="onEditionSelected($event)"
      (retryEditionLoad)="retryCvEditionLoad()"
    />
  `,
  styles: [':host { display: block; }'],
})
export class PlaybillCvPanelComponent {
  private readonly playbillService = inject(PlaybillDossierService);
  private readonly profileService = inject(ProfileService);
  private readonly localeService = inject(LocaleService);
  private readonly destroyRef = inject(DestroyRef);

  private cvEditionLoadToken = 0;
  private isDestroyed = false;

  readonly cvEdition = input.required<Locale>();
  readonly selectedCvPath = input.required<string>();
  readonly selectedDownloadLabel = input.required<string>();
  readonly editionChange = output<Locale>();

  readonly copy = this.localeService.copy;
  private readonly cvEditionRetryNonce = signal(0);
  private readonly cvEditionFullProfiles = signal<Partial<Record<Locale, LinkedInProfile>>>({});
  private readonly cvEditionUiCopies = signal<Partial<Record<Locale, UiCopy>>>({});
  readonly cvEditionLoading = signal(false);
  readonly cvEditionError = signal(false);

  readonly cvEditionFullProfile = computed<LinkedInProfile | null>(() => {
    const edition = this.cvEdition();
    const localLoaded = this.cvEditionFullProfiles()[edition];
    if (localLoaded) {
      return localLoaded;
    }
    const serviceCached = this.profileService.getCachedProfileForLocale?.(edition);
    if (serviceCached) {
      return serviceCached;
    }
    return edition === this.localeService.locale() ? this.profileService.profile() : null;
  });

  readonly cvEditionProfile = computed(() => {
    const full = this.cvEditionFullProfile();
    if (full) {
      return full;
    }
    const edition = this.cvEdition();
    return this.profileService.getShellForLocale?.(edition) ?? this.profileService.shell();
  });

  readonly cvEditionCopy = computed<UiCopy>(() => {
    const edition = this.cvEdition();
    const localLoaded = this.cvEditionUiCopies()[edition];
    if (localLoaded) {
      return localLoaded;
    }
    const cached = this.localeService.getCachedCopyForLocale?.(edition);
    if (cached) {
      return cached;
    }
    const base = this.localeService.getCopyForLocale?.(edition) ?? this.copy();
    if (edition === 'es') {
      return {
        ...base,
        playbill: {
          ...base.playbill,
          ...ES_PLAYBILL_FOLIO_FALLBACK,
        },
      };
    }
    return base;
  });

  readonly cvEditionLocation = computed<string | null>(() => {
    const profile = this.cvEditionProfile();
    if (!profile) return null;
    if ('locationDisplay' in profile && profile.locationDisplay?.trim()) {
      return profile.locationDisplay.trim();
    }
    const loc = profile.location;
    if (!loc) return null;
    const parts = [loc.city?.trim(), loc.country?.trim()].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : null;
  });

  readonly cvEditionProofMetrics = computed(() =>
    computeHeroProofMetrics(this.cvEditionProfile(), new Date(), this.cvEdition())
  );

  readonly cvEditionExecutiveSummary = computed(() => {
    const profile = this.cvEditionProfile();
    if (!profile) return '';
    if ('summary' in profile && profile.summary?.trim()) {
      return profile.summary.trim();
    }
    return profile.valueProposition?.trim() ?? '';
  });

  readonly cvEditionFeaturedSkills = computed(() => {
    const edition = this.cvEdition();
    const skills = this.cvEditionProfile()?.featuredSkills ?? [];
    return skills.map((s) => formatSkillDisplayLabel(s, edition)).filter(Boolean);
  });

  readonly cvEditionFeaturedProjects = computed(() => {
    const fullProfile = this.cvEditionFullProfile();
    const profileProjects = fullProfile?.projects ?? [];
    const featuredFromProfile = profileProjects.filter((item) => isFeaturedProject(item));

    if (featuredFromProfile.length > 0) {
      return featuredFromProfile.map((item) => ({
        name: item.name.trim(),
        category: item.category?.trim() ?? null,
        description: item.description?.trim() ?? null,
      }));
    }

    const editionShell =
      this.profileService.getShellForLocale?.(this.cvEdition()) ?? this.profileService.shell();
    const shellProjects = (
      editionShell?.featuredProjects ??
      this.profileService.shell()?.featuredProjects ??
      []
    )
      .map((name) => name.trim())
      .filter((name) => name.length > 0);
    return shellProjects.map((manifestName) => {
      const matched = profileProjects.find(
        (item) => item.name.trim().toLowerCase() === manifestName.toLowerCase()
      );
      return {
        name: manifestName,
        category: matched?.category?.trim() ?? null,
        description: matched?.description?.trim() ?? null,
      };
    });
  });

  readonly cvEditionRecentExperience = computed(() =>
    this.mapRecentExperience(
      this.cvEditionFullProfile()?.experience ?? [],
      this.cvEditionCopy().dateRange.present
    )
  );

  constructor() {
    effect(() => {
      const isOpen = this.playbillService.isOpen();
      const edition = this.cvEdition();
      this.cvEditionRetryNonce();

      if (isOpen) {
        untracked(() => {
          void this.loadCvEditionData(edition);
        });
      }
    });

    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.cvEditionLoadToken += 1;
    });
  }

  onEditionSelected(edition: Locale): void {
    if (this.cvEdition() === edition) {
      if (this.cvEditionError() && !this.cvEditionLoading()) {
        this.cvEditionRetryNonce.update((nonce) => nonce + 1);
      }
      return;
    }
    this.editionChange.emit(edition);
  }

  retryCvEditionLoad(): void {
    if (this.cvEditionLoading()) {
      return;
    }
    this.cvEditionRetryNonce.update((nonce) => nonce + 1);
  }

  private mapRecentExperience(
    experience: readonly ProfileExperience[],
    presentLabel: string
  ): PlaybillExperienceHighlight[] {
    return experience.slice(0, 2).map((role) => {
      const startYear = role.startDate ? new Date(role.startDate).getUTCFullYear() : null;
      const endYear = role.endDate ? new Date(role.endDate).getUTCFullYear() : null;
      const startText = startYear !== null && !Number.isNaN(startYear) ? String(startYear) : '';
      const endText = role.isCurrent
        ? presentLabel
        : endYear !== null && !Number.isNaN(endYear)
          ? String(endYear)
          : '';
      const period = startText && endText ? `${startText} — ${endText}` : startText || endText;
      const summary = role.summary?.trim() || getFirstParagraph(role.description) || null;
      return {
        id: role.id,
        title: role.title,
        company: role.company,
        period,
        summary,
      };
    });
  }

  private async loadCvEditionData(edition: Locale): Promise<void> {
    const token = ++this.cvEditionLoadToken;

    const cachedProfile =
      this.cvEditionFullProfiles()[edition] ??
      this.profileService.getCachedProfileForLocale?.(edition) ??
      (edition === this.localeService.locale() ? this.profileService.profile() : null);

    const cachedCopy =
      this.cvEditionUiCopies()[edition] ??
      this.localeService.getCachedCopyForLocale?.(edition) ??
      null;

    if (cachedProfile && !this.cvEditionFullProfiles()[edition]) {
      this.cvEditionFullProfiles.update((current) => ({ ...current, [edition]: cachedProfile }));
    }
    if (cachedCopy && !this.cvEditionUiCopies()[edition]) {
      this.cvEditionUiCopies.update((current) => ({ ...current, [edition]: cachedCopy }));
    }

    const needsProfile =
      !cachedProfile && typeof this.profileService.loadProfileForLocale === 'function';
    const needsCopy = !cachedCopy && typeof this.localeService.loadCopyForLocale === 'function';

    if (!needsProfile && !needsCopy) {
      this.cvEditionLoading.set(false);
      this.cvEditionError.set(false);
      return;
    }

    this.cvEditionLoading.set(true);
    this.cvEditionError.set(false);

    const profileTask: Promise<LinkedInProfile | null> = needsProfile
      ? this.profileService.loadProfileForLocale(edition)
      : Promise.resolve(cachedProfile);

    const copyTask: Promise<UiCopy | null> = needsCopy
      ? this.localeService.loadCopyForLocale(edition)
      : Promise.resolve(cachedCopy);

    const [profileResult, copyResult] = await Promise.allSettled([profileTask, copyTask]);

    if (this.isDestroyed || token !== this.cvEditionLoadToken) {
      return;
    }

    let failed = false;

    if (profileResult.status === 'fulfilled' && profileResult.value) {
      this.cvEditionFullProfiles.update((current) => ({
        ...current,
        [edition]: profileResult.value as LinkedInProfile,
      }));
    } else if (profileResult.status === 'rejected') {
      failed = true;
    }

    if (copyResult.status === 'fulfilled' && copyResult.value) {
      this.cvEditionUiCopies.update((current) => ({
        ...current,
        [edition]: copyResult.value as UiCopy,
      }));
    } else if (copyResult.status === 'rejected') {
      failed = true;
    }

    this.cvEditionLoading.set(false);
    this.cvEditionError.set(failed);
  }
}
