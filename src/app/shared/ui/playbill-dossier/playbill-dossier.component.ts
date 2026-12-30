import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import {
  type Locale,
  LocaleService,
  PlaybillDossierService,
  type PlaybillTab,
  ProfileService,
} from '@core';
import { ContactContextService } from '@core/services/contact-context.service';
import { RecruiterBriefService } from '@core/services/recruiter-brief.service';
import {
  CV_MANIFEST_FEATURED_PROJECTS,
  computeHeroProofMetrics,
  getCvPathForLocale,
  getRoleFocusOptions,
  type RecruiterRoleFocus,
} from '@core/utils/recruiter-brief';
import { ModalDialogComponent } from '../modal-dialog/modal-dialog.component';

@Component({
  selector: 'app-playbill-dossier',
  imports: [ModalDialogComponent],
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
        <span class="playbill-corner playbill-corner--tl" aria-hidden="true"></span>
        <span class="playbill-corner playbill-corner--tr" aria-hidden="true"></span>
        <span class="playbill-corner playbill-corner--bl" aria-hidden="true"></span>
        <span class="playbill-corner playbill-corner--br" aria-hidden="true"></span>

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
            aria-controls="playbill-panel-brief"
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
            aria-controls="playbill-panel-cv"
            data-testid="playbill-tab-cv"
            (click)="selectTab('cv')"
          >
            {{ copy().playbill.cvTabLabel }}
          </button>
        </div>

        <!-- Tab Panel: Recruiter Brief -->
        @if (activeTab() === 'brief') {
          <div
            id="playbill-panel-brief"
            class="playbill-panel"
            role="tabpanel"
            aria-labelledby="playbill-tab-brief"
            data-testid="playbill-panel-brief"
          >
            <!-- Role Focus Selector Bar -->
            <div class="playbill-role-bar">
              <span class="playbill-role-heading">{{ copy().playbill.roleFocusHeading }}</span>
              <!-- biome-ignore lint/a11y/useSemanticElements: Preserves Art Deco segmented control while exposing an accessible group -->
              <div
                class="playbill-role-group"
                role="group"
                [attr.aria-label]="copy().playbill.roleFocusGroupAriaLabel"
              >
                @for (option of roleOptions(); track option.id) {
                  <button
                    type="button"
                    class="playbill-role-btn"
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
                      <div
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
                      </div>
                    }

                    @if (briefPreview().inquiry; as inquiry) {
                      <div class="brief-inquiry-block" data-testid="playbill-inquiry-block">
                        <p class="brief-inquiry-kicker">{{ copy().playbill.activeInquiryHeading }}</p>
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
                    class="playbill-primary-btn"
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
                      class="playbill-secondary-btn"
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
              <aside class="playbill-cv-aside" data-testid="playbill-cv-card">
                <div class="playbill-cv-card-inner">
                  <div>
                    <h4 class="cv-card-heading">{{ copy().playbill.cvCardHeading }}</h4>
                    @if (careerSummaryLine()) {
                      <p class="cv-card-metrics" data-testid="playbill-cv-metrics">
                        {{ careerSummaryLine() }}
                      </p>
                    }

                    @if (featuredProjects().length > 0) {
                      <p class="cv-card-section-label">
                        {{ copy().playbill.featuredProjectsHeading }}
                      </p>
                      <ul class="cv-featured-list" data-testid="playbill-featured-projects">
                        @for (project of featuredProjects(); track project.name) {
                          <li class="cv-featured-item">
                            <span class="cv-featured-diamond" aria-hidden="true">◆</span>
                            <span>{{ project.name }}</span>
                          </li>
                        }
                      </ul>
                    }
                  </div>

                  <div class="cv-card-footer">
                    <div class="cv-edition-row">
                      <span class="cv-edition-label">{{ copy().playbill.editionLabel }}</span>
                      <!-- biome-ignore lint/a11y/useSemanticElements: Preserves compact Art Deco edition switch -->
                      <div
                        class="cv-edition-group"
                        role="group"
                        [attr.aria-label]="copy().playbill.editionGroupAriaLabel"
                      >
                        <button
                          type="button"
                          class="cv-edition-btn"
                          [class.is-active]="cvEdition() === 'en'"
                          [attr.aria-pressed]="cvEdition() === 'en'"
                          data-testid="playbill-cv-edition-en"
                          (click)="setCvEdition('en')"
                        >
                          EN
                        </button>
                        <button
                          type="button"
                          class="cv-edition-btn"
                          [class.is-active]="cvEdition() === 'es'"
                          [attr.aria-pressed]="cvEdition() === 'es'"
                          data-testid="playbill-cv-edition-es"
                          (click)="setCvEdition('es')"
                        >
                          ES
                        </button>
                      </div>
                    </div>

                    <a
                      [href]="selectedCvPath()"
                      download
                      class="playbill-download-btn"
                      data-testid="playbill-download-cv"
                    >
                      {{ selectedDownloadLabel() }}
                    </a>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        }

        <!-- Tab Panel: CV Preview -->
        @if (activeTab() === 'cv') {
          <div
            id="playbill-panel-cv"
            class="playbill-panel"
            role="tabpanel"
            aria-labelledby="playbill-tab-cv"
            data-testid="playbill-panel-cv"
          >
            <div class="cv-folio-card">
              <header class="cv-folio-header">
                <div>
                  <p class="cv-folio-kicker">{{ copy().playbill.cvFolioKicker }}</p>
                  <h4 class="cv-folio-name">{{ activeProfile()?.fullName }}</h4>
                  @if (activeProfile()?.headline) {
                    <p class="cv-folio-headline">{{ activeProfile()?.headline }}</p>
                  }
                </div>
                @if (briefPreview().location) {
                  <span class="cv-folio-location">{{ briefPreview().location }}</span>
                }
              </header>

              @if (executiveSummary()) {
                <p class="cv-folio-summary">{{ executiveSummary() }}</p>
              }

              @if (proofMetrics().length > 0) {
                <ul class="cv-folio-metrics">
                  @for (metric of proofMetrics(); track metric.id) {
                    <li class="cv-folio-metric">
                      <span class="cv-folio-metric-value">{{ metric.value }}</span>
                      <span class="cv-folio-metric-label">{{ metric.label }}</span>
                    </li>
                  }
                </ul>
              }

              @if (featuredSkills().length > 0) {
                <div class="cv-folio-block">
                  <p class="cv-card-section-label">{{ copy().playbill.keySkillsHeading }}</p>
                  <ul class="cv-skills-list">
                    @for (skill of featuredSkills(); track skill) {
                      <li class="cv-skill-chip">{{ skill }}</li>
                    }
                  </ul>
                </div>
              }

              @if (featuredProjects().length > 0) {
                <div class="cv-folio-block">
                  <p class="cv-card-section-label">{{ copy().playbill.featuredProjectsHeading }}</p>
                  <div class="cv-projects-grid" data-testid="playbill-cv-featured-projects">
                    @for (project of featuredProjects(); track project.name) {
                      <article class="cv-project-tile">
                        <div class="cv-project-tile-header">
                          <span class="cv-featured-diamond" aria-hidden="true">◆</span>
                          <h5 class="cv-project-tile-title">{{ project.name }}</h5>
                        </div>
                        @if (project.category) {
                          <p class="cv-project-tile-meta">{{ project.category }}</p>
                        }
                        @if (project.description) {
                          <p class="cv-project-tile-desc">{{ project.description }}</p>
                        }
                      </article>
                    }
                  </div>
                </div>
              }

              @if (recentExperience().length > 0) {
                <div class="cv-folio-block">
                  <p class="cv-card-section-label">
                    {{ copy().playbill.experienceHighlightsHeading }}
                  </p>
                  <div class="cv-experience-grid">
                    @for (role of recentExperience(); track role.id) {
                      <article class="cv-experience-tile">
                        <p class="cv-experience-period">{{ role.period }}</p>
                        <h5 class="cv-experience-title">{{ role.title }}</h5>
                        <p class="cv-experience-company">{{ role.company }}</p>
                        @if (role.summary) {
                          <p class="cv-experience-summary">{{ role.summary }}</p>
                        }
                      </article>
                    }
                  </div>
                </div>
              }

              <footer class="cv-folio-footer">
                <p class="cv-folio-note">{{ copy().playbill.verifiedSourceNote }}</p>
                <div class="cv-folio-actions">
                  <!-- biome-ignore lint/a11y/useSemanticElements: Preserves compact Art Deco edition switch -->
                  <div
                    class="cv-edition-group"
                    role="group"
                    [attr.aria-label]="copy().playbill.editionGroupAriaLabel"
                  >
                    <button
                      type="button"
                      class="cv-edition-btn"
                      [class.is-active]="cvEdition() === 'en'"
                      [attr.aria-pressed]="cvEdition() === 'en'"
                      data-testid="playbill-cv-tab-edition-en"
                      (click)="setCvEdition('en')"
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      class="cv-edition-btn"
                      [class.is-active]="cvEdition() === 'es'"
                      [attr.aria-pressed]="cvEdition() === 'es'"
                      data-testid="playbill-cv-tab-edition-es"
                      (click)="setCvEdition('es')"
                    >
                      ES
                    </button>
                  </div>

                  <a
                    [href]="selectedCvPath()"
                    download
                    class="playbill-primary-btn playbill-download-link"
                    data-testid="playbill-cv-tab-download"
                  >
                    {{ selectedDownloadLabel() }}
                  </a>
                </div>
              </footer>
            </div>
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

  private copyResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private copyAnnounceTimerId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  readonly copy = this.localeService.copy;
  readonly activeTab = this.playbillService.activeTab;
  readonly roleFocus = this.playbillService.roleFocus;
  readonly inquiryContext = this.contactContextService.context;

  readonly cvEdition = signal<Locale>(this.localeService.locale());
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
    const skills = this.activeProfile()?.featuredSkills ?? [];
    return skills.map((s) => s.trim()).filter(Boolean);
  });

  readonly featuredProjects = computed(() => {
    const fullProfile = this.profileService.profile();
    const profileProjects = fullProfile?.projects ?? [];

    return CV_MANIFEST_FEATURED_PROJECTS.map((manifestName) => {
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

  readonly selectedCvPath = computed(() => getCvPathForLocale(this.cvEdition()));

  readonly selectedDownloadLabel = computed(() =>
    this.cvEdition() === 'es'
      ? this.copy().playbill.downloadCvEs
      : this.copy().playbill.downloadCvEn
  );

  constructor() {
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

    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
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
    this.cvEdition.set(edition);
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
