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
import { type Locale, LocaleService, PlaybillDossierService, ProfileService } from '@core';
import { ContactContextService } from '@core/services/contact-context.service';
import { RecruiterBriefService } from '@core/services/recruiter-brief.service';
import { isFeaturedProject } from '@core/utils/profile-curation.mjs';
import {
  computeHeroProofMetrics,
  getRoleFocusOptions,
  type RecruiterRoleFocus,
} from '@core/utils/recruiter-brief';
import { PlaybillCvCardComponent } from './playbill-cv-card.component';

@Component({
  selector: 'app-playbill-brief-panel',
  imports: [PlaybillCvCardComponent],
  template: `
    <!-- Role Focus Selector Bar -->
    <div class="playbill-role-bar">
      <span class="playbill-role-heading deco-kicker deco-kicker--bronze">{{
        copy().playbill.roleFocusHeading
      }}</span>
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
              <nav class="brief-links" [attr.aria-label]="copy().playbill.linksAriaLabel">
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
                <p class="brief-inquiry-kicker deco-kicker deco-kicker--accent">
                  {{ copy().playbill.activeInquiryHeading }}
                </p>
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
        (editionChange)="editionChange.emit($event)"
      />
    </div>
  `,
  styles: [
    `
      :host {
        --l: color-mix(in srgb, var(--accent-gold), transparent 62%);
        --ls: color-mix(in srgb, var(--accent-gold), transparent 76%);
      }

      :host,
      .playbill-brief-column,
      .playbill-preview-shell,
      .playbill-preview-box,
      .brief-inquiry-block {
        display: flex;
        flex-direction: column;
      }

      :host,
      .playbill-brief-column {
        gap: 0.85rem;
      }

      .playbill-role-bar,
      .playbill-copy-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem;
      }

      .playbill-role-bar {
        justify-content: space-between;
        padding-bottom: 0.9rem;
        border-bottom: 1px solid var(--ls);
      }

      .playbill-role-group {
        flex-wrap: wrap;
      }

      .playbill-role-btn {
        min-height: 44px;
        min-width: 44px;
        padding: 0.45rem 0.75rem;
        border-left: 1px solid var(--border-control-gold);

        &:first-child {
          border-left: 0;
        }
      }

      .playbill-columns {
        display: grid;
        grid-template-columns: minmax(0, 1.85fr) minmax(240px, 1fr);
        gap: 1.2rem;
      }

      .playbill-brief-column {
        justify-content: space-between;
        min-width: 0;
      }

      .playbill-preview-shell {
        border: 1px solid var(--border-control-gold);
        background: var(--surface-subtle);
        padding: 4px;
      }

      .playbill-preview-box {
        border: 1px solid var(--ls);
        background: var(--surface-elevated);
        padding: 1rem 1.15rem;
        font-size: 0.875rem;
        line-height: 1.6;
        user-select: all;
        gap: 0.5rem;

        p {
          margin: 0;
          color: var(--ink-secondary);
        }
      }

      .brief-headline,
      .brief-inquiry-heading {
        font-weight: 700;
        color: var(--ink-primary);
      }

      .brief-label {
        color: var(--ink-bronze);
        font-weight: 600;
      }

      .brief-links {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem 0.55rem;
        padding-top: 0.55rem;
        border-top: 1px solid var(--ls);
        user-select: text;
        font-size: 0.84rem;
        color: var(--ink-muted);
      }

      .brief-link {
        color: var(--ink-accent);
        text-decoration: underline;
        text-underline-offset: 3px;
      }

      .brief-inquiry-block {
        margin-top: 0.35rem;
        padding: 0.7rem 0.85rem;
        border: 1px solid var(--l);
        background: color-mix(in srgb, var(--accent-gold), transparent 92%);
        gap: 0.2rem;
        font-size: 0.82rem;
      }

      .playbill-primary-btn,
      .playbill-secondary-btn {
        padding: 0.6rem 1rem;
        font-size: 0.72rem;
        border-color: var(--border-control-gold-strong);
      }

      .playbill-copy-helper {
        margin: 0;
        font-size: 0.8rem;
        color: var(--ink-muted);
      }

      .playbill-copy-fallback {
        margin: 0;
        padding: 0.7rem 0.9rem;
        border: 1px solid var(--color-warning);
        background: color-mix(in srgb, var(--color-warning), transparent 88%);
        font-size: 0.82rem;
        line-height: 1.5;
      }

      @media (max-width: 768px) {
        .playbill-columns {
          grid-template-columns: 1fr;
        }

        .playbill-role-group {
          width: 100%;
          display: grid;
          grid-template-columns: 1fr;
        }

        .playbill-role-btn {
          border-left: 0;
          border-top: 1px solid var(--border-control-gold);

          &:first-child {
            border-top: 0;
          }
        }
      }
    `,
  ],
})
export class PlaybillBriefPanelComponent {
  private readonly playbillService = inject(PlaybillDossierService);
  private readonly profileService = inject(ProfileService);
  private readonly localeService = inject(LocaleService);
  private readonly recruiterBriefService = inject(RecruiterBriefService);
  private readonly contactContextService = inject(ContactContextService);
  private readonly destroyRef = inject(DestroyRef);

  private copyResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private copyAnnounceTimerId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  readonly cvEdition = input.required<Locale>();
  readonly selectedCvPath = input.required<string>();
  readonly selectedDownloadLabel = input.required<string>();
  readonly editionChange = output<Locale>();

  readonly copy = this.localeService.copy;
  readonly roleFocus = this.playbillService.roleFocus;
  readonly inquiryContext = this.contactContextService.context;

  readonly briefCopied = signal(false);
  readonly inquiryCopied = signal(false);
  readonly copyFailed = signal(false);
  readonly copyStatusMessage = signal('');

  readonly activeProfile = computed(
    () => this.profileService.profile() ?? this.profileService.shell()
  );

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

  constructor() {
    effect(() => {
      this.playbillService.isOpen();
      untracked(() => {
        this.resetCopyFeedback();
      });
    });

    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.clearCopyTimers();
    });
  }

  selectRoleFocus(roleFocus: RecruiterRoleFocus): void {
    this.playbillService.setRoleFocus(roleFocus);
    this.resetCopyFeedback();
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
