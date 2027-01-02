import {
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  formatLocationDisplay,
  type HashParamInput,
  LocaleService,
  ProfileService,
  resolveProjectSlug,
} from '@core';
import { ContactContextService } from '@core/services/contact-context.service';
import { KeyboardNavigationService } from '@core/services/keyboard-navigation.service';
import { RecruiterBriefService } from '@core/services/recruiter-brief.service';
import {
  buildMailtoHref,
  type ContactInquiryTopic,
  DEFAULT_CONTACT_TOPIC,
} from '@core/utils/contact-correspondence';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';
import { PlaybillTriggerButtonComponent } from '@shared/ui/playbill-trigger-button/playbill-trigger-button.component';
import { ContactInquiryBannerComponent } from './contact-inquiry-banner.component';

@Component({
  selector: 'app-contact',
  imports: [
    SectionCopyLinkComponent,
    ContactInquiryBannerComponent,
    PlaybillTriggerButtonComponent,
  ],
  template: `
    <section
      #contactSection
      class="section-transition contact-section"
      id="contact"
      aria-labelledby="contact-title"
      role="region"
      data-testid="contact-section"
    >
      <div class="container">
        <div class="corner-deco contact-shell">
          <div class="card-deco contact-card">
            <div class="section-heading-row">
              <h2
                #contactTitle
                class="text-center"
                id="contact-title"
                tabindex="-1"
              >{{ copy().contact.title }}</h2>
              <app-section-copy-link
                sectionId="contact"
                [hashParams]="contactCopyHashParams()"
                [sectionLabel]="copy().contact.title" />
            </div>

            <div class="divider-deco contact-divider" aria-hidden="true">
              <div class="divider-icon">
                <span aria-hidden="true">✉</span>
              </div>
            </div>

            <div
              class="contact-topic-chips"
              role="group"
              [attr.aria-label]="copy().contact.topicsGroupAriaLabel"
              data-testid="contact-topic-chips"
            >
              @for (item of topicChips(); track item.id) {
                <button
                  type="button"
                  class="contact-topic-chip deco-btn deco-btn--chip"
                  [class.is-active]="!inquiryContext() && selectedTopic() === item.id"
                  [attr.aria-pressed]="!inquiryContext() && selectedTopic() === item.id"
                  [attr.data-testid]="'contact-topic-' + item.id"
                  (click)="selectTopic(item.id)"
                >
                  {{ item.label }}
                </button>
              }
            </div>

            <app-contact-inquiry-banner
              [inquiryContext]="inquiryContext()"
              [inquiryCopyHashParams]="inquiryCopyHashParams()"
              [inquiryCopyLabel]="inquiryCopyLabel()"
              [correspondenceDraft]="correspondenceDraft()"
              [senderCompany]="senderCompany()"
              [roleOrFocus]="roleOrFocus()"
              [mailtoHref]="mailtoHref()"
              [contactEmail]="contactEmail()"
              [linkedInUrl]="linkedInUrl()"
              [canResetDraft]="canResetDraft()"
              [inquiryBriefCopied]="inquiryBriefCopied()"
              [draftCopied]="draftCopied()"
              (clearContext)="clearInquiryContext()"
              (resetDraft)="resetDraft()"
              (copyDraftForLinkedIn)="copyDraftForLinkedIn()"
              (copyInquiryBrief)="copyInquiryBrief()"
              (copyActiveDraft)="copyActiveDraft()"
              (subjectChange)="updateDraftSubject($event)"
              (bodyChange)="updateDraftBody($event)"
              (senderCompanyChange)="updateSenderCompany($event)"
              (roleOrFocusChange)="updateRoleOrFocus($event)"
              (appendTimeline)="appendTimelineContext()"
            />
            <span
              class="sr-only"
              role="status"
              aria-live="polite"
              aria-atomic="true"
              data-testid="contact-brief-copy-status"
            >{{ inquiryBriefStatusMessage() }}</span>

            <div class="contact-meta-strip" data-testid="contact-meta-strip">
              <p class="contact-availability" data-testid="contact-availability">
                {{ locationDisplay() || copy().contact.fallbackAvailability }}
              </p>
              @if (formattedLanguages()) {
                <p class="contact-languages" data-testid="contact-languages">
                  {{ copy().contact.languagesLabel }} {{ formattedLanguages() }}
                </p>
              }
              @if (!contactEmail() && !inquiryContext()) {
                <p class="contact-email-fallback" data-testid="contact-email-fallback">
                  {{ copy().contact.emailFallback }}
                </p>
              }
            </div>

            @if (linkedInUrl() || githubUrl() || contactEmail()) {
              <dl
                class="contact-print-links print-only"
                [attr.aria-label]="copy().contact.printLinksAriaLabel"
                data-testid="contact-print-links"
              >
                @if (contactEmail(); as email) {
                  <div class="contact-print-link-row" data-testid="contact-print-email">
                    <dt class="contact-print-link-label">{{ copy().contact.emailLabel }}</dt>
                    <dd class="contact-print-link-value">{{ email }}</dd>
                  </div>
                }
                @if (linkedInUrl(); as linkedIn) {
                  <div class="contact-print-link-row" data-testid="contact-print-linkedin">
                    <dt class="contact-print-link-label">{{ copy().contact.printLinkedInLabel }}</dt>
                    <dd class="contact-print-link-value">{{ linkedIn }}</dd>
                  </div>
                }
                @if (githubUrl(); as github) {
                  <div class="contact-print-link-row" data-testid="contact-print-github">
                    <dt class="contact-print-link-label">{{ copy().contact.printGitHubLabel }}</dt>
                    <dd class="contact-print-link-value">{{ github }}</dd>
                  </div>
                }
              </dl>
            }

            <div class="contact-actions-bar" data-testid="contact-actions-bar">
              <ul
                class="contact-methods deco-list"
                [attr.aria-label]="copy().contact.methodsAriaLabel"
                data-testid="contact-methods"
              >
                <li class="contact-method-item">
                  <app-playbill-trigger-button
                    #primaryContactAction
                    tab="brief"
                    buttonClass="contact-link deco-btn"
                    testId="contact-playbill-btn"
                  >
                    <span>{{ copy().contact.openPlaybill }}</span>
                  </app-playbill-trigger-button>
                </li>

                @if (mailtoHref(); as mailto) {
                  <li class="contact-method-item">
                    <a
                      [href]="mailto"
                      class="contact-link deco-btn"
                      [attr.aria-label]="copy().contact.sendEmailAriaPrefix + contactEmail()"
                      data-testid="contact-email"
                    >
                      <span class="contact-icon" aria-hidden="true">@</span>
                      <span>{{ copy().contact.emailLabel }}</span>
                    </a>
                    <button
                      type="button"
                      class="contact-copy-btn deco-btn"
                      (click)="copyEmail(contactEmail()!)"
                      [attr.aria-label]="copy().contact.copyEmailAria"
                      [attr.title]="copied() ? copy().contact.copiedTitle : copy().contact.copyEmailTitle"
                      data-testid="contact-copy-email"
                    >
                      <span class="contact-icon" aria-hidden="true">{{ copied() ? '✓' : '⎘' }}</span>
                    </button>
                    <span
                      class="sr-only"
                      role="status"
                      aria-live="polite"
                      aria-atomic="true"
                      data-testid="contact-copy-status"
                    >{{ copyStatusMessage() }}</span>
                  </li>
                }

                @if (mailtoHref() && linkedInUrl()) {
                  <li class="contact-method-item">
                    <a
                      [href]="linkedInUrl()!"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="contact-link deco-btn"
                      data-testid="contact-linkedin"
                    >
                      <span class="contact-icon" aria-hidden="true">
                        <svg
                          viewBox="0 0 24 24"
                          width="18"
                          height="18"
                          fill="currentColor"
                          aria-hidden="true"
                          focusable="false"
                        >
                          <path
                            d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1s2.48 1.12 2.48 2.5zM.5 8h4V23h-4V8zm7.5 0h3.8v2.05h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V23h-4v-7.9c0-1.88-.03-4.3-2.62-4.3-2.62 0-3.02 2.05-3.02 4.16V23h-4V8z"
                          />
                        </svg>
                      </span>
                      <span>LinkedIn<span class="sr-only">{{ copy().contact.profileSr }}</span></span>
                    </a>
                  </li>
                }

                @if (githubUrl(); as github) {
                  <li class="contact-method-item">
                    <a
                      [href]="github"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="contact-link deco-btn"
                      data-testid="contact-github"
                    >
                      <span class="contact-icon" aria-hidden="true">
                        <svg
                          viewBox="0 0 24 24"
                          width="18"
                          height="18"
                          fill="currentColor"
                          aria-hidden="true"
                          focusable="false"
                        >
                          <path
                            d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.69-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.08 11.08 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.79-.01 3.17 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"
                          />
                        </svg>
                      </span>
                      <span>GitHub<span class="sr-only">{{ copy().contact.profileSr }}</span></span>
                    </a>
                  </li>
                }
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: [
    `
      :host {
        --g: var(--color-gold);
        --bc: var(--border-control);
        --gl: color-mix(in srgb, var(--color-gold), transparent 55%);
      }

      .contact-section { padding-block: clamp(1.5rem, 3.5vh, 2.75rem); }
      .contact-shell { max-width: 720px; margin-inline: auto; position: relative; }
      .contact-card { padding: clamp(1.1rem, 2.5vw, 1.65rem) clamp(1.15rem, 3vw, 2rem); }
      .contact-divider { margin-block: 0.4rem 0.85rem; }

      .contact-topic-chips { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.65rem; margin-block-end: 0.85rem; }

      .contact-topic-chip {
        padding: 0.55rem 0.65rem;
        border-color: var(--bc);
        line-height: 1.3;
        text-align: center;

        &:is(:hover, :focus-visible) { border-color: var(--accent-gold-strong); background: var(--surface-elevated); color: var(--ink-accent); }
        &.is-active { border-color: var(--accent-gold-strong); background: var(--accent-gold-soft); color: var(--surface-inverse); }
      }

      .contact-meta-strip {
        margin-block: 0.6rem 0.7rem;
        padding-block: 0.3rem 0.55rem;
        border-block-end: 1px solid var(--gl);
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 0.15rem;
      }

      .contact-availability,
      .contact-languages,
      .contact-email-fallback { margin-block-end: 0; line-height: 1.35; }
      .contact-availability { font-size: 0.8rem; font-weight: 600; color: var(--ink-primary); }
      .contact-languages { font-size: 0.76rem; color: var(--ink-muted); }
      .contact-email-fallback { margin-block-start: 0.15rem; font-size: 0.76rem; font-style: italic; color: var(--ink-muted); }

      .contact-actions-bar { margin-block-start: 0.25rem; }
      .contact-methods { width: 100%; display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 0.65rem; }
      .contact-method-item { display: flex; align-items: stretch; gap: 0.4rem; min-width: 0; }

      :host ::ng-deep .contact-link,
      .contact-copy-btn {
        min-height: var(--touch-target-min);
        border-color: var(--bc);
        &:is(:hover, :focus-visible) { border-color: var(--g); background: var(--color-cream-light); color: var(--color-text); }
      }

      :host ::ng-deep .contact-link { flex: 1; gap: 0.6rem; padding: 0.45rem 0.75rem; font-size: 0.72rem; letter-spacing: 0.13em; border-block-end: 1px solid var(--bc); }
      .contact-copy-btn { min-width: var(--touch-target-min); color: var(--color-gold-text); padding: 0 0.65rem; }

      .contact-icon {
        width: 24px;
        aspect-ratio: 1;
        display: grid;
        place-items: center;
        background: var(--color-black);
        color: var(--g);
        font: 600 0.76rem var(--font-display);
        flex-shrink: 0;
        svg { width: 14px; height: 14px; }
      }

      @container section-container (max-width: 720px) {
        .contact-topic-chips, .contact-methods { grid-template-columns: 1fr; }
      }

      @media print {
        .contact-print-links {
          display: grid;
          gap: 0.4rem;
          margin: 0.55rem 0 0;
        }

        .contact-print-link-row {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          align-items: baseline;
          gap: 0.35rem 0.65rem;
        }

        .contact-print-link-label {
          font-family: var(--font-display);
          font-size: 0.72rem;
          font-weight: 700;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          color: #111111;
        }

        .contact-print-link-value {
          margin: 0;
          font-family: var(--font-body);
          font-size: 0.84rem;
          color: #111111;
          overflow-wrap: anywhere;
        }
      }
    `,
  ],
})
export class ContactComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly recruiterBriefService = inject(RecruiterBriefService);
  private readonly contactContextService = inject(ContactContextService);
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly localeService = inject(LocaleService);
  private readonly profileService = inject(ProfileService);
  private readonly contactTitle = viewChild<ElementRef<HTMLElement>>('contactTitle');
  private readonly primaryContactAction =
    viewChild<PlaybillTriggerButtonComponent>('primaryContactAction');
  private readonly contactSection = viewChild<ElementRef<HTMLElement>>('contactSection');
  private copyResetTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private copyAnnounceTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private inquiryBriefResetTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private inquiryBriefAnnounceTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private previousInquiryKey: string | null = null;
  private isDestroyed = false;

  profile = this.profileService.profile;
  readonly shell = computed(() => this.profileService.shell?.() ?? null);
  private readonly summarySource = computed(() => {
    const profile = this.profile();
    const shell = this.shell();
    const localeSwitchError = this.profileService.localeSwitchError?.() ?? null;
    if (localeSwitchError && shell) {
      return shell;
    }
    return profile ?? shell;
  });
  readonly contactEmail = computed(
    () => this.profile()?.contactInfo?.email ?? this.shell()?.contactInfo?.email ?? null
  );
  readonly linkedInUrl = computed(
    () => this.profile()?.linkedInUrl ?? this.shell()?.linkedInUrl ?? null
  );
  readonly githubUrl = computed(
    () => this.profile()?.contactInfo?.github ?? this.shell()?.contactInfo?.github ?? null
  );
  readonly inquiryContext = this.contactContextService.context;
  readonly inquiryCopyHashParams = computed<HashParamInput | null>(() => {
    const ctx = this.inquiryContext();
    if (!ctx) return null;
    const project = resolveProjectSlug({
      id: ctx.projectId,
      name: ctx.projectName,
      slug: ctx.projectSlug ?? undefined,
    });
    return {
      project,
      layer: ctx.layerId,
      adr: ctx.adrCode,
    };
  });
  readonly inquiryCopyLabel = computed<string>(() => {
    const ctx = this.inquiryContext();
    if (!ctx) return this.copy().contact.title;
    const adrPart = ctx.adrCode ? ` · ${ctx.adrCode}` : '';
    return `${this.copy().contact.inquiryKicker}: ${ctx.projectName}${adrPart}`;
  });
  readonly selectedTopic = this.contactContextService.topic;
  readonly senderCompany = this.contactContextService.senderCompany;
  readonly roleOrFocus = this.contactContextService.roleOrFocus;
  readonly canResetDraft = computed(() => {
    if (this.inquiryContext()) {
      return this.contactContextService.isDraftModified();
    }
    return (
      this.selectedTopic() !== DEFAULT_CONTACT_TOPIC || this.contactContextService.isDraftModified()
    );
  });
  readonly contactCopyHashParams = computed<HashParamInput | null>(() => {
    if (this.inquiryContext()) {
      return null;
    }
    const topic = this.selectedTopic();
    return topic === DEFAULT_CONTACT_TOPIC ? null : { topic };
  });
  readonly correspondenceDraft = this.contactContextService.draft;
  readonly topicChips = computed<readonly { id: ContactInquiryTopic; label: string }[]>(() => [
    { id: 'advisory', label: this.copy().contact.topicAdvisory },
    { id: 'role', label: this.copy().contact.topicRole },
    { id: 'ai', label: this.copy().contact.topicAi },
  ]);
  readonly mailtoHref = computed(() => {
    const email = this.contactEmail();
    const draft = this.correspondenceDraft();
    return buildMailtoHref(email, draft.subject, draft.body);
  });
  readonly draftCopied = signal(false);
  readonly locationDisplay = computed(() => formatLocationDisplay(this.summarySource()));
  readonly copy = this.localeService.copy;
  readonly copied = signal(false);
  readonly inquiryBriefCopied = signal(false);
  readonly inquiryBriefStatusMessage = signal('');
  readonly formattedLanguages = computed(() => {
    const languages = (this.profile()?.languages ?? []).filter((item) => item.language.trim());
    if (languages.length === 0) return '';
    return languages
      .map((item) => {
        const proficiency = item.proficiency.trim();
        return proficiency ? `${item.language.trim()} (${proficiency})` : item.language.trim();
      })
      .join(' · ');
  });
  readonly copyStatusMessage = signal('');

  constructor() {
    if (this.profileService.requestFullProfile) {
      this.profileService.requestFullProfile();
    } else {
      void this.profileService.ensureFullProfileLoaded?.().catch(() => undefined);
    }
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.clearCopyTimers();
      this.clearInquiryBriefTimers();
    });

    effect(() => {
      const ctx = this.inquiryContext();
      const nextKey = ctx ? `${ctx.projectId}\0${ctx.briefText}` : null;
      if (this.previousInquiryKey !== null && this.previousInquiryKey !== nextKey) {
        this.resetInquiryBriefCopyState();
      }
      this.previousInquiryKey = nextKey;
    });
  }

  selectTopic(topic: ContactInquiryTopic): void {
    this.previousInquiryKey = null;
    this.resetInquiryBriefCopyState();
    this.contactContextService.selectTopic(topic);
  }

  updateDraftSubject(subject: string): void {
    this.contactContextService.setDraftSubject(subject);
  }

  updateDraftBody(body: string): void {
    this.contactContextService.setDraftBody(body);
  }

  updateSenderCompany(company: string): void {
    this.contactContextService.setDraftContext({ senderCompany: company });
  }

  updateRoleOrFocus(roleOrFocus: string): void {
    this.contactContextService.setDraftContext({ roleOrFocus });
  }

  appendTimelineContext(): void {
    const snippet = this.copy().contact.timelineSnippet;
    if (this.contactContextService.bodyOverride() !== null) {
      const currentBody = this.correspondenceDraft().body;
      if (!currentBody.includes(snippet)) {
        const nextBody = currentBody.trim() ? `${currentBody.trim()}\n\n${snippet}` : snippet;
        this.contactContextService.setDraftBody(nextBody);
      }
      return;
    }

    const currentNote = this.contactContextService.customNote().trim();
    if (!currentNote.includes(snippet)) {
      const nextNote = currentNote ? `${currentNote}\n\n${snippet}` : snippet;
      this.contactContextService.setDraftContext({ customNote: nextNote });
    }
  }

  resetDraft(): void {
    if (!this.canResetDraft()) return;
    if (this.inquiryContext()) {
      this.resetInquiryBriefCopyState();
      this.contactContextService.clearDraftEdits();
      this.focusAfterClearingInquiryContext();
      this.announceInquiryBriefStatus(this.copy().contact.projectDraftResetStatus);
      return;
    }
    this.previousInquiryKey = null;
    this.resetInquiryBriefCopyState();
    this.contactContextService.resetTopic();
    this.focusAfterClearingInquiryContext();
    this.announceInquiryBriefStatus(this.copy().contact.draftResetStatus);
  }

  clearInquiryContext(): void {
    this.previousInquiryKey = null;
    this.resetInquiryBriefCopyState();
    this.focusAfterClearingInquiryContext();
    this.contactContextService.clearContext();
    this.keyboardNav.setSectionHashState?.('contact', null, null, 'replace');
    this.announceInquiryBriefStatus(this.copy().contact.inquiryContextClearedStatus);
  }

  private focusAfterClearingInquiryContext(): void {
    if (this.isDestroyed) return;

    const heading = this.contactTitle()?.nativeElement;
    if (heading?.isConnected && typeof heading.focus === 'function') {
      heading.focus({ preventScroll: true });
      return;
    }

    const primaryAction = this.primaryContactAction()?.nativeElement;
    if (primaryAction?.isConnected && typeof primaryAction.focus === 'function') {
      primaryAction.focus({ preventScroll: true });
      return;
    }

    const section = this.contactSection()?.nativeElement;
    if (!section) return;

    const interactiveElements = section.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    for (const el of interactiveElements) {
      if (el.closest('.contact-inquiry-banner')) continue;
      if (typeof el.focus === 'function') {
        el.focus({ preventScroll: true });
        return;
      }
    }
  }

  private resetInquiryBriefCopyState(): void {
    this.clearInquiryBriefTimers();
    this.inquiryBriefCopied.set(false);
    this.draftCopied.set(false);
    this.inquiryBriefStatusMessage.set('');
  }

  async copyActiveDraft(): Promise<void> {
    const draftText = this.correspondenceDraft().clipboardText;
    const copied = await this.writeTextToClipboard(draftText);
    if (this.isDestroyed) return;

    this.draftCopied.set(copied);
    this.announceInquiryBriefStatus(
      copied ? this.copy().contact.draftCopiedStatus : this.copy().contact.draftCopyErrorStatus
    );
  }

  async copyDraftForLinkedIn(): Promise<void> {
    const draftText = this.correspondenceDraft().clipboardText;
    const copied = await this.writeTextToClipboard(draftText);
    if (this.isDestroyed) return;

    this.draftCopied.set(copied);
    this.announceInquiryBriefStatus(
      copied
        ? this.copy().contact.draftLinkedInCopiedStatus
        : this.copy().contact.draftLinkedInCopyErrorStatus
    );
  }

  private async writeTextToClipboard(text: string): Promise<boolean> {
    if (
      !text ||
      typeof navigator === 'undefined' ||
      !navigator.clipboard ||
      typeof navigator.clipboard.writeText !== 'function'
    ) {
      return false;
    }

    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  async copyInquiryBrief(): Promise<void> {
    const ctx = this.inquiryContext();
    if (!ctx) return;

    const copied = await this.recruiterBriefService.copyBrief(this.summarySource(), undefined, ctx);
    if (this.isDestroyed || this.inquiryContext()?.briefText !== ctx.briefText) return;

    this.inquiryBriefCopied.set(copied);
    this.announceInquiryBriefStatus(
      copied
        ? this.copy().contact.architectureBriefCopiedStatus
        : this.copy().contact.architectureBriefCopyErrorStatus
    );
  }

  private announceInquiryBriefStatus(message: string): void {
    this.clearInquiryBriefTimers();
    if (this.inquiryBriefStatusMessage() === message) {
      this.inquiryBriefStatusMessage.set('');
      this.inquiryBriefAnnounceTimeoutId = setTimeout(() => {
        this.inquiryBriefAnnounceTimeoutId = null;
        this.inquiryBriefStatusMessage.set(message);
      }, 0);
    } else {
      this.inquiryBriefStatusMessage.set(message);
    }
    this.inquiryBriefResetTimeoutId = setTimeout(() => {
      this.inquiryBriefResetTimeoutId = null;
      this.inquiryBriefCopied.set(false);
      this.draftCopied.set(false);
      this.inquiryBriefStatusMessage.set('');
    }, 2000);
  }

  private clearInquiryBriefTimers(): void {
    if (this.inquiryBriefAnnounceTimeoutId !== null) {
      clearTimeout(this.inquiryBriefAnnounceTimeoutId);
      this.inquiryBriefAnnounceTimeoutId = null;
    }
    if (this.inquiryBriefResetTimeoutId !== null) {
      clearTimeout(this.inquiryBriefResetTimeoutId);
      this.inquiryBriefResetTimeoutId = null;
    }
  }

  async copyEmail(email: string): Promise<void> {
    if (!email) return;

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(email);
        if (this.isDestroyed) return;
        this.copied.set(true);
        this.announceCopyStatus(this.copy().contact.emailCopiedStatus);
      } catch {
        // Clipboard access may be denied in non-secure or restricted contexts
        if (this.isDestroyed) return;
        this.copied.set(false);
        this.announceCopyStatus(this.copy().contact.emailCopyErrorStatus);
      }
      return;
    }

    this.copied.set(false);
    this.announceCopyStatus(this.copy().contact.emailCopyErrorStatus);
  }

  private announceCopyStatus(message: string): void {
    this.clearCopyTimers();

    if (this.copyStatusMessage() === message) {
      this.copyStatusMessage.set('');
      this.copyAnnounceTimeoutId = setTimeout(() => {
        this.copyAnnounceTimeoutId = null;
        this.copyStatusMessage.set(message);
      }, 0);
    } else {
      this.copyStatusMessage.set(message);
    }

    this.copyResetTimeoutId = setTimeout(() => {
      this.copyResetTimeoutId = null;
      this.copied.set(false);
      this.copyStatusMessage.set('');
    }, 2000);
  }

  private clearCopyTimers(): void {
    if (this.copyAnnounceTimeoutId !== null) {
      clearTimeout(this.copyAnnounceTimeoutId);
      this.copyAnnounceTimeoutId = null;
    }
    if (this.copyResetTimeoutId !== null) {
      clearTimeout(this.copyResetTimeoutId);
      this.copyResetTimeoutId = null;
    }
  }
}
