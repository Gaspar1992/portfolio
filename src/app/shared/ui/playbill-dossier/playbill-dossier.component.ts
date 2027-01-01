import {
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  type LinkedInProfile,
  type Locale,
  LocaleService,
  PlaybillDossierService,
  type PlaybillTab,
  ProfileService,
  type UiCopy,
} from '@core';
import { ContactContextService } from '@core/services/contact-context.service';
import { RecruiterBriefService } from '@core/services/recruiter-brief.service';
import { isFeaturedProject } from '@core/utils/profile-curation.mjs';
import {
  computeHeroProofMetrics,
  getCvPathForLocale,
  getRoleFocusOptions,
  type RecruiterRoleFocus,
} from '@core/utils/recruiter-brief';
import { formatSkillDisplayLabel } from '@core/utils/skill-display-labels.mjs';
import { ModalDialogComponent } from '../modal-dialog/modal-dialog.component';
import { PlaybillCvCardComponent } from './playbill-cv-card.component';
import { PlaybillCvFolioComponent } from './playbill-cv-folio.component';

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
  selector: 'app-playbill-dossier',
  imports: [ModalDialogComponent, PlaybillCvCardComponent, PlaybillCvFolioComponent],
  template: `
    <app-modal-dialog
      class="playbill-modal-host"
      [open]="playbillService.isOpen"
      variant="centered"
      [kicker]="copy().playbill.kicker"
      [title]="dialogTitle()"
      titleId="playbill-dossier-title"
      dialogId="playbill-dossier-dialog"
      dialogTestId="playbill-dossier-dialog"
      closeButtonTestId="playbill-close-btn"
      [closeLabel]="copy().playbill.closeAriaLabel"
      [triggerElement]="playbillService.triggerElement()"
      (closed)="close()"
    >
      <div class="playbill-inner-frame">
        <span class="playbill-corner deco-corner-bracket deco-corner-bracket--tl" aria-hidden="true"></span>
        <span class="playbill-corner deco-corner-bracket deco-corner-bracket--tr" aria-hidden="true"></span>
        <span class="playbill-corner deco-corner-bracket deco-corner-bracket--bl" aria-hidden="true"></span>
        <span class="playbill-corner deco-corner-bracket deco-corner-bracket--br" aria-hidden="true"></span>

        <!-- Navigation Tabs -->
        <div
          class="playbill-tabs"
          role="tablist"
          [attr.aria-label]="copy().playbill.tabsAriaLabel"
          (keydown)="onTablistKeydown($event)"
        >
          <button
            type="button"
            role="tab"
            id="playbill-tab-brief"
            class="playbill-tab"
            [class.is-active]="activeTab() === 'brief'"
            [attr.aria-selected]="activeTab() === 'brief'"
            [attr.tabindex]="activeTab() === 'brief' ? 0 : -1"
            [attr.aria-controls]="activeTab() === 'brief' ? 'playbill-panel-brief' : null"
            data-testid="playbill-tab-brief"
            (click)="selectTab('brief')"
          >
            {{ copy().playbill.briefTabLabel }}
          </button>
          <button
            type="button"
            role="tab"
            id="playbill-tab-cv"
            class="playbill-tab"
            [class.is-active]="activeTab() === 'cv'"
            [attr.aria-selected]="activeTab() === 'cv'"
            [attr.tabindex]="activeTab() === 'cv' ? 0 : -1"
            [attr.aria-controls]="activeTab() === 'cv' ? 'playbill-panel-cv' : null"
            data-testid="playbill-tab-cv"
            (click)="selectTab('cv')"
          >
            {{ copy().playbill.cvTabLabel }}
          </button>
        </div>

        <!-- Tab Panel: Recruiter Brief -->
        @if (activeTab() === 'brief') {
          <div
            #activePanel
            id="playbill-panel-brief"
            class="playbill-panel"
            role="tabpanel"
            aria-labelledby="playbill-tab-brief"
            data-testid="playbill-panel-brief"
          >
            <!-- Role Focus Selector Bar -->
            <div class="playbill-role-bar">
              <span class="playbill-role-heading deco-kicker deco-kicker--bronze">{{ copy().playbill.roleFocusHeading }}</span>
              <!-- biome-ignore lint/a11y/useSemanticElements: Preserves Art Deco segmented control while exposing an accessible group -->
              <div
                class="playbill-role-group deco-segmented"
                role="group"
                [attr.aria-label]="copy().playbill.roleFocusGroupAriaLabel"
              >
                @for (option of roleOptions(); track option.id) {
                  <button
                    type="button"
                    class="playbill-role-btn deco-segmented-btn"
                    [class.is-active]="roleFocus() === option.id"
                    [attr.aria-pressed]="roleFocus() === option.id"
                    [attr.data-testid]="'playbill-role-' + option.id"
                    (click)="selectRoleFocus(option.id)"
                  >
                    {{ option.label }}
                  </button>
                }
              </div>
            </div>

            <!-- Two-Column Editorial Body -->
            <div class="playbill-columns">
              <!-- Left Column: Brief Preview & Copy -->
              <div class="playbill-brief-column">
                <div class="playbill-preview-shell">
                  <div
                    class="playbill-preview-box"
                    tabindex="0"
                    role="region"
                    [attr.aria-label]="copy().playbill.previewAriaLabel"
                    data-testid="playbill-brief-preview"
                  >
                    @if (briefPreview().headline) {
                      <p class="brief-headline" data-testid="playbill-brief-headline">
                        {{ briefPreview().headline }}
                      </p>
                    }
                    @if (briefPreview().location) {
                      <p class="brief-row">
                        <span class="brief-label">{{ copy().playbill.locationLabel }}</span>
                        {{ briefPreview().location }}
                      </p>
                    }
                    @if (briefPreview().focus) {
                      <p class="brief-row" data-testid="playbill-brief-focus">
                        <span class="brief-label">{{ copy().playbill.focusLabel }}</span>
                        {{ briefPreview().focus }}
                      </p>
                    }
                    @if (briefPreview().skills.length > 0) {
                      <p class="brief-row" data-testid="playbill-brief-skills">
                        <span class="brief-label">{{ copy().playbill.keySkillsLabel }}</span>
                        {{ briefPreview().skills.join(', ') }}
                      </p>
                    }

                    @if (briefPreview().links.length > 0) {
                      <nav
                        class="brief-links"
                        [attr.aria-label]="copy().playbill.linksAriaLabel"
                      >
                        @for (link of briefPreview().links; track link.id; let last = $last) {
                          <a
                            class="brief-link"
                            [href]="link.url"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {{ link.label }}
                          </a>
                          @if (!last) {
                            <span class="brief-link-sep" aria-hidden="true">·</span>
                          }
                        }
                      </nav>
                    }

                    @if (briefPreview().inquiry; as inquiry) {
                      <div class="brief-inquiry-block" data-testid="playbill-inquiry-block">
                        <p class="brief-inquiry-kicker deco-kicker deco-kicker--accent">{{ copy().playbill.activeInquiryHeading }}</p>
                        <p class="brief-inquiry-line brief-inquiry-heading">{{ inquiry.heading }}</p>
                        @if (inquiry.layer) {
                          <p class="brief-inquiry-line">{{ inquiry.layer }}</p>
                        }
                        @if (inquiry.decision) {
                          <p class="brief-inquiry-line">{{ inquiry.decision }}</p>
                        }
                        @if (inquiry.context) {
                          <p class="brief-inquiry-line">{{ inquiry.context }}</p>
                        }
                      </div>
                    }
                  </div>
                </div>

                <div class="playbill-copy-actions">
                  <button
                    type="button"
                    class="playbill-primary-btn deco-btn deco-btn--primary"
                    data-testid="playbill-copy-brief-btn"
                    (click)="copyBrief()"
                  >
                    <svg
                      class="playbill-btn-icon"
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.9"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <rect x="9" y="9" width="13" height="13" rx="1"></rect>
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                    </svg>
                    <span>{{
                      briefCopied()
                        ? copy().playbill.briefCopiedButton
                        : copy().playbill.copyBriefButton
                    }}</span>
                  </button>

                  @if (inquiryContext()) {
                    <button
                      type="button"
                      class="playbill-secondary-btn deco-btn"
                      data-testid="playbill-copy-inquiry-btn"
                      (click)="copyInquiryOnly()"
                    >
                      <span>{{
                        inquiryCopied()
                          ? copy().playbill.inquiryCopiedButton
                          : copy().playbill.copyInquiryOnlyButton
                      }}</span>
                    </button>
                  }

                  <span class="playbill-copy-helper">{{ copy().playbill.copyHelperText }}</span>
                </div>

                @if (copyFailed()) {
                  <p
                    class="playbill-copy-fallback"
                    role="alert"
                    data-testid="playbill-copy-fallback-notice"
                  >
                    {{ copy().playbill.copyFallbackNotice }}
                  </p>
                }

                <span
                  class="sr-only"
                  role="status"
                  aria-live="polite"
                  aria-atomic="true"
                  data-testid="playbill-copy-status"
                >
                  {{ copyStatusMessage() }}
                </span>
              </div>

              <!-- Right Column: Curriculum Vitae Executive Card -->
              <app-playbill-cv-card
                [careerSummaryLine]="careerSummaryLine()"
                [featuredProjects]="featuredProjects()"
                [cvEdition]="cvEdition()"
                [selectedCvPath]="selectedCvPath()"
                [selectedDownloadLabel]="selectedDownloadLabel()"
                (editionChange)="setCvEdition($event)"
              />
            </div>
          </div>
        }

        <!-- Tab Panel: CV Preview -->
        @if (activeTab() === 'cv') {
          <div
            #activePanel
            id="playbill-panel-cv"
            class="playbill-panel"
            role="tabpanel"
            aria-labelledby="playbill-tab-cv"
            data-testid="playbill-panel-cv"
          >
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
              (editionSelected)="setCvEdition($event)"
              (retryEditionLoad)="retryCvEditionLoad()"
            />
          </div>
        }
      </div>
    </app-modal-dialog>
  `,
  styleUrl: './playbill-dossier.component.scss',
})
export class PlaybillDossierComponent {
  protected readonly playbillService = inject(PlaybillDossierService);
  private readonly profileService = inject(ProfileService);
  private readonly localeService = inject(LocaleService);
  private readonly recruiterBriefService = inject(RecruiterBriefService);
  private readonly contactContextService = inject(ContactContextService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly activePanelRef = viewChild<ElementRef<HTMLElement>>('activePanel');

  private copyResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private copyAnnounceTimerId: ReturnType<typeof setTimeout> | null = null;
  private cvEditionLoadToken = 0;
  private isDestroyed = false;

  readonly copy = this.localeService.copy;
  readonly activeTab = this.playbillService.activeTab;
  readonly roleFocus = this.playbillService.roleFocus;
  readonly inquiryContext = this.contactContextService.context;

  readonly cvEdition = signal<Locale>(this.localeService.locale());
  private readonly cvEditionRetryNonce = signal(0);
  private readonly cvEditionFullProfiles = signal<Partial<Record<Locale, LinkedInProfile>>>({});
  private readonly cvEditionUiCopies = signal<Partial<Record<Locale, UiCopy>>>({});
  readonly cvEditionLoading = signal(false);
  readonly cvEditionError = signal(false);
  readonly briefCopied = signal(false);
  readonly inquiryCopied = signal(false);
  readonly copyFailed = signal(false);
  readonly copyStatusMessage = signal('');

  readonly activeProfile = computed(
    () => this.profileService.profile() ?? this.profileService.shell()
  );

  readonly dialogTitle = computed(() => {
    const fullName = this.activeProfile()?.fullName?.trim();
    const suffix = this.copy().playbill.titleSuffix;
    return fullName ? `${fullName} — ${suffix}` : suffix;
  });

  readonly roleOptions = computed(() => getRoleFocusOptions(this.localeService.locale()));

  readonly briefPreview = computed(() =>
    this.recruiterBriefService.buildPreview(
      this.activeProfile(),
      this.localeService.locale(),
      this.inquiryContext(),
      this.roleFocus()
    )
  );

  readonly proofMetrics = computed(() =>
    computeHeroProofMetrics(this.activeProfile(), new Date(), this.localeService.locale())
  );

  readonly careerSummaryLine = computed(() => {
    const metrics = this.proofMetrics();
    const years = metrics.find((m) => m.id === 'experience-years');
    const architectSince = metrics.find((m) => m.id === 'architect-since');
    const parts: string[] = [];
    if (years) {
      parts.push(`${years.value} ${years.label}`);
    }
    if (architectSince) {
      parts.push(`${architectSince.label} ${architectSince.value}`);
    }
    return parts.join(' · ');
  });

  readonly executiveSummary = computed(() => {
    const profile = this.activeProfile();
    if (!profile) return '';
    if ('summary' in profile && profile.summary?.trim()) {
      return profile.summary.trim();
    }
    return profile.valueProposition?.trim() ?? '';
  });

  readonly featuredSkills = computed(() => {
    const locale = this.localeService.locale();
    const skills = this.activeProfile()?.featuredSkills ?? [];
    return skills
      .map((skill) => formatSkillDisplayLabel(skill, locale))
      .filter((skill) => skill.length > 0);
  });

  readonly featuredProjects = computed(() => {
    const fullProfile = this.profileService.profile();
    if (fullProfile) {
      return (fullProfile.projects ?? [])
        .filter((project) => isFeaturedProject(project))
        .map((project) => ({
          id: project.id,
          name: project.name.trim(),
          category: project.category?.trim() || null,
          description: project.description?.trim() || null,
        }))
        .filter((project) => project.name.length > 0);
    }

    const shellProjects = this.profileService.shell()?.featuredProjects ?? [];
    return shellProjects
      .map((name) => name.trim())
      .filter((name) => name.length > 0)
      .map((name, index) => ({
        id: `shell-featured-${index}`,
        name,
        category: null,
        description: null,
      }));
  });

  readonly recentExperience = computed(() => {
    const fullProfile = this.profileService.profile();
    const experience = fullProfile?.experience ?? [];
    const presentLabel = this.copy().dateRange.present;

    return experience.slice(0, 2).map((role) => {
      const startYear = role.startDate ? new Date(role.startDate).getUTCFullYear() : null;
      const endYear = role.endDate ? new Date(role.endDate).getUTCFullYear() : null;
      const startText = startYear && !Number.isNaN(startYear) ? String(startYear) : '';
      const endText = role.isCurrent
        ? presentLabel
        : endYear && !Number.isNaN(endYear)
          ? String(endYear)
          : presentLabel;
      return {
        id: role.id,
        title: role.title,
        company: role.company,
        period: startText ? `${startText} — ${endText}` : endText,
        summary: role.summary?.trim() || null,
      };
    });
  });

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

    const edition = this.cvEdition();
    const shellProjects =
      this.profileService.getShellForLocale?.(edition)?.featuredProjects ??
      this.profileService.shell()?.featuredProjects ??
      [];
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

  readonly cvEditionRecentExperience = computed(() => {
    const fullProfile = this.cvEditionFullProfile();
    const experience = fullProfile?.experience ?? [];
    const presentLabel = this.cvEditionCopy().dateRange.present;

    return experience.slice(0, 2).map((role) => {
      const startYear = role.startDate ? new Date(role.startDate).getUTCFullYear() : null;
      const endYear = role.endDate ? new Date(role.endDate).getUTCFullYear() : null;
      const startText = startYear && !Number.isNaN(startYear) ? String(startYear) : '';
      const endText = role.isCurrent
        ? presentLabel
        : endYear && !Number.isNaN(endYear)
          ? String(endYear)
          : presentLabel;
      return {
        id: role.id,
        title: role.title,
        company: role.company,
        period: startText ? `${startText} — ${endText}` : endText,
        summary: role.summary?.trim() || null,
      };
    });
  });

  readonly selectedCvPath = computed(() => getCvPathForLocale(this.cvEdition()));

  readonly selectedDownloadLabel = computed(() =>
    this.cvEdition() === 'es'
      ? this.copy().playbill.downloadCvEs
      : this.copy().playbill.downloadCvEn
  );

  constructor() {
    this.playbillService.setDialogMounted(true);

    effect(() => {
      const isOpen = this.playbillService.isOpen();
      const activeLocale = this.localeService.locale();

      if (isOpen) {
        untracked(() => {
          this.cvEdition.set(activeLocale);
          this.resetCopyFeedback();
          void this.profileService.ensureFullProfileLoaded?.().catch(() => {
            // Shell data remains available if full profile chunk fails
          });
        });
      }
    });

    effect(() => {
      const isOpen = this.playbillService.isOpen();
      const tab = this.activeTab();
      const edition = this.cvEdition();
      this.cvEditionRetryNonce();

      if (isOpen && tab === 'cv') {
        untracked(() => {
          void this.loadCvEditionData(edition);
        });
      }
    });

    effect(() => {
      const isOpen = this.playbillService.isOpen();
      this.activeTab();
      const panel = this.activePanelRef()?.nativeElement;

      if (isOpen && panel) {
        panel.scrollTop = 0;
      }
    });

    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.playbillService.setDialogMounted(false);
      this.clearCopyTimers();
    });
  }

  close(): void {
    this.resetCopyFeedback();
    this.playbillService.close();
  }

  selectTab(tab: PlaybillTab): void {
    this.playbillService.setTab(tab);
  }

  onTablistKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const nextTab: PlaybillTab = this.activeTab() === 'brief' ? 'cv' : 'brief';
      this.selectTab(nextTab);
      this.focusTabButton(nextTab);
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.selectTab('brief');
      this.focusTabButton('brief');
    } else if (event.key === 'End') {
      event.preventDefault();
      this.selectTab('cv');
      this.focusTabButton('cv');
    }
  }

  selectRoleFocus(roleFocus: RecruiterRoleFocus): void {
    this.playbillService.setRoleFocus(roleFocus);
    this.resetCopyFeedback();
  }

  setCvEdition(edition: Locale): void {
    if (this.cvEdition() === edition) {
      if (this.cvEditionError() && !this.cvEditionLoading()) {
        this.cvEditionRetryNonce.update((nonce) => nonce + 1);
      }
      return;
    }
    this.cvEdition.set(edition);
  }

  retryCvEditionLoad(): void {
    if (this.cvEditionLoading()) {
      return;
    }
    this.cvEditionRetryNonce.update((nonce) => nonce + 1);
  }

  async copyBrief(): Promise<void> {
    const copied = await this.recruiterBriefService.copyText(this.briefPreview().plainText);
    if (this.isDestroyed) return;

    this.briefCopied.set(copied);
    this.inquiryCopied.set(false);
    this.copyFailed.set(!copied);
    this.announceCopyStatus(
      copied
        ? this.copy().contact.recruiterBriefCopiedStatus
        : this.copy().playbill.copyFallbackNotice
    );
  }

  async copyInquiryOnly(): Promise<void> {
    const ctx = this.inquiryContext();
    if (!ctx) return;

    const inquiryOnly = this.recruiterBriefService.buildBrief(
      null,
      this.localeService.locale(),
      ctx
    );
    const copied = await this.recruiterBriefService.copyText(inquiryOnly);
    if (this.isDestroyed) return;

    this.inquiryCopied.set(copied);
    this.briefCopied.set(false);
    this.copyFailed.set(!copied);
    this.announceCopyStatus(
      copied
        ? this.copy().contact.architectureBriefCopiedStatus
        : this.copy().playbill.copyFallbackNotice
    );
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

  private focusTabButton(tab: PlaybillTab): void {
    if (typeof document === 'undefined') return;
    const id = tab === 'brief' ? 'playbill-tab-brief' : 'playbill-tab-cv';
    document.getElementById(id)?.focus();
  }

  private announceCopyStatus(message: string): void {
    this.clearCopyTimers();

    if (this.copyStatusMessage() === message) {
      this.copyStatusMessage.set('');
      this.copyAnnounceTimerId = setTimeout(() => {
        this.copyAnnounceTimerId = null;
        this.copyStatusMessage.set(message);
      }, 0);
    } else {
      this.copyStatusMessage.set(message);
    }

    this.copyResetTimerId = setTimeout(() => {
      this.copyResetTimerId = null;
      this.briefCopied.set(false);
      this.inquiryCopied.set(false);
    }, 2500);
  }

  private resetCopyFeedback(): void {
    this.clearCopyTimers();
    this.briefCopied.set(false);
    this.inquiryCopied.set(false);
    this.copyFailed.set(false);
    this.copyStatusMessage.set('');
  }

  private clearCopyTimers(): void {
    if (this.copyAnnounceTimerId !== null) {
      clearTimeout(this.copyAnnounceTimerId);
      this.copyAnnounceTimerId = null;
    }
    if (this.copyResetTimerId !== null) {
      clearTimeout(this.copyResetTimerId);
      this.copyResetTimerId = null;
    }
  }
}
