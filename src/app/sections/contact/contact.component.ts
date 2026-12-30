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
  PlaybillDossierService,
  type PlaybillTab,
  ProfileService,
  resolveProjectSlug,
} from '@core';
import { ContactContextService } from '@core/services/contact-context.service';
import { RecruiterBriefService } from '@core/services/recruiter-brief.service';
import { buildMailtoHref, type ContactInquiryTopic } from '@core/utils/contact-correspondence';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';

@Component({
  selector: 'app-contact',
  imports: [SectionCopyLinkComponent],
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
                  class="contact-topic-chip"
                  [class.is-active]="!inquiryContext() && selectedTopic() === item.id"
                  [attr.aria-pressed]="!inquiryContext() && selectedTopic() === item.id"
                  [attr.data-testid]="'contact-topic-' + item.id"
                  (click)="selectTopic(item.id)"
                >
                  {{ item.label }}
                </button>
              }
            </div>

            @if (inquiryContext(); as ctx) {
              <div
                class="contact-inquiry-banner"
                tabindex="-1"
                data-testid="contact-inquiry-context"
              >
                <div class="inquiry-banner-header">
                  <span class="inquiry-kicker">{{ copy().contact.inquiryKicker }}</span>
                  <div class="inquiry-banner-actions">
                    <app-section-copy-link
                      sectionId="contact"
                      [hashParams]="inquiryCopyHashParams()"
                      [sectionLabel]="inquiryCopyLabel()"
                      buttonTestId="contact-inquiry-copy-link" />
                    <button
                      type="button"
                      class="inquiry-clear-btn"
                      (click)="clearInquiryContext()"
                      data-testid="contact-clear-context"
                    >
                      {{ copy().contact.clearContext }}
                    </button>
                  </div>
                </div>
                <h3 class="inquiry-topic" data-testid="contact-inquiry-topic">
                  {{ ctx.projectName }}
                  @if (ctx.adrCode && ctx.adrTitle) {
                    <span class="inquiry-adr-ref">· {{ ctx.adrCode }}: {{ ctx.adrTitle }}</span>
                  }
                </h3>
                <p class="draft-subject" data-testid="contact-draft-subject">
                  <strong>{{ copy().contact.draftSubjectLabel }}</strong>
                  {{ correspondenceDraft().subject }}
                </p>
                <p class="inquiry-brief-preview" data-testid="contact-inquiry-brief">
                  {{ ctx.briefText }}
                </p>
                <div class="inquiry-actions">
                  @if (mailtoHref(); as mailto) {
                    <a
                      [href]="mailto"
                      class="btn-deco btn-gold inquiry-direct-btn"
                      [attr.aria-label]="copy().contact.sendEmailAriaPrefix + contactEmail()"
                      data-testid="contact-inquiry-direct-action"
                    >
                      <svg
                        class="inquiry-action-icon"
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.9"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <rect x="3" y="5" width="18" height="14" rx="1"></rect>
                        <path d="M3 7l9 6 9-6"></path>
                      </svg>
                      <span>{{ copy().contact.emailAboutArchitecture }}</span>
                    </a>
                  } @else if (linkedInUrl(); as url) {
                    <a
                      [href]="url"
                      target="_blank"
                      rel="noopener noreferrer"
                      (click)="copyDraftForLinkedIn()"
                      class="btn-deco btn-gold inquiry-direct-btn"
                      data-testid="contact-inquiry-direct-action"
                    >
                      <svg
                        class="inquiry-action-icon"
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="currentColor"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <path
                          d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1s2.48 1.12 2.48 2.5zM.5 8h4V23h-4V8zm7.5 0h3.8v2.05h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V23h-4v-7.9c0-1.88-.03-4.3-2.62-4.3-2.62 0-3.02 2.05-3.02 4.16V23h-4V8z"
                        />
                      </svg>
                      <span>{{ copy().contact.copyMessageAndOpenLinkedIn }}</span>
                    </a>
                  }
                  <button
                    type="button"
                    class="btn-deco inquiry-copy-btn"
                    (click)="copyInquiryBrief()"
                    data-testid="contact-copy-brief"
                  >
                    <span>{{ inquiryBriefCopied() ? copy().contact.architectureBriefCopied : copy().contact.copyArchitectureBrief }}</span>
                  </button>
                </div>
              </div>
            } @else {
              <div
                class="contact-inquiry-banner contact-draft-box"
                data-testid="contact-correspondence-draft"
              >
                <div class="inquiry-banner-header">
                  <span class="inquiry-kicker">{{ copy().contact.draftKicker }}</span>
                  <button
                    type="button"
                    class="inquiry-clear-btn"
                    (click)="resetDraft()"
                    data-testid="contact-reset-draft"
                  >
                    {{ copy().contact.resetDraft }}
                  </button>
                </div>
                <p class="draft-subject" data-testid="contact-draft-subject">
                  <strong>{{ copy().contact.draftSubjectLabel }}</strong>
                  {{ correspondenceDraft().subject }}
                </p>
                <p class="draft-body" data-testid="contact-draft-body">
                  {{ correspondenceDraft().body }}
                </p>
                <div class="inquiry-actions">
                  @if (mailtoHref(); as mailto) {
                    <a
                      [href]="mailto"
                      class="btn-deco btn-gold inquiry-direct-btn"
                      [attr.aria-label]="
                        copy().contact.sendEmailAriaPrefix + profile()?.contactInfo?.email
                      "
                      data-testid="contact-draft-primary-action"
                    >
                      <svg
                        class="inquiry-action-icon"
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.9"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <rect x="3" y="5" width="18" height="14" rx="1"></rect>
                        <path d="M3 7l9 6 9-6"></path>
                      </svg>
                      <span>{{ copy().contact.emailAboutArchitecture }}</span>
                    </a>
                  } @else if (profile()?.linkedInUrl) {
                    <a
                      [href]="profile()?.linkedInUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      (click)="copyDraftForLinkedIn()"
                      class="btn-deco btn-gold inquiry-direct-btn"
                      data-testid="contact-draft-primary-action"
                    >
                      <svg
                        class="inquiry-action-icon"
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="currentColor"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <path
                          d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1s2.48 1.12 2.48 2.5zM.5 8h4V23h-4V8zm7.5 0h3.8v2.05h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V23h-4v-7.9c0-1.88-.03-4.3-2.62-4.3-2.62 0-3.02 2.05-3.02 4.16V23h-4V8z"
                        />
                      </svg>
                      <span>{{ copy().contact.copyMessageAndOpenLinkedIn }}</span>
                    </a>
                  }
                  <button
                    type="button"
                    class="btn-deco inquiry-copy-btn"
                    (click)="copyActiveDraft()"
                    data-testid="contact-copy-draft"
                  >
                    <span>{{ draftCopied() ? copy().contact.draftCopied : copy().contact.copyDraft }}</span>
                  </button>
                </div>
              </div>
            }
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
            </div>

            @if (!contactEmail() && !inquiryContext()) {
              <div class="contact-email-fallback-box">
                <p class="contact-email-fallback" data-testid="contact-email-fallback">
                  {{ copy().contact.emailFallback }}
                </p>
              </div>
            }

            <div class="contact-recruiter-bar" data-testid="contact-recruiter-bar">
              <button
                type="button"
                class="btn-deco contact-brief-btn"
                (click)="openPlaybill($event, 'brief')"
                data-testid="contact-playbill-btn"
              >
                <span>{{ copy().contact.openPlaybill }}</span>
              </button>
              <button
                type="button"
                class="btn-deco contact-brief-btn"
                (click)="copyRecruiterBrief()"
                data-testid="contact-copy-recruiter-brief"
              >
                <span>{{ briefCopied() ? copy().contact.recruiterBriefCopied : copy().contact.copyRecruiterBrief }}</span>
              </button>
              <span
                class="sr-only"
                role="status"
                aria-live="polite"
                aria-atomic="true"
                data-testid="contact-brief-status"
              >{{ briefStatusMessage() }}</span>
            </div>

            <div class="contact-actions-bar" data-testid="contact-actions-bar">
              <div class="contact-cv-wrapper">
                <a
                  #primaryContactAction
                  [href]="cvPath()"
                  download
                  class="btn-deco btn-gold contact-cv-btn"
                  data-testid="contact-cv-download"
                  (click)="openPlaybillFromLink($event, 'cv')"
                >
                  <svg
                    class="contact-cv-icon"
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="1.8"
                    viewBox="0 0 24 24"
                  >
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                    <line x1="12" x2="12" y1="18" y2="12"></line>
                    <polyline points="9 15 12 18 15 15"></polyline>
                  </svg>
                  <span>{{ copy().contact.downloadCv }}<span class="sr-only">{{ copy().nav.downloadCvPdfSr }}</span></span>
                </a>
              </div>

              <ul
                class="contact-methods"
                [attr.aria-label]="copy().contact.methodsAriaLabel"
                data-testid="contact-methods"
              >
              @if (mailtoHref(); as mailto) {
                <li class="contact-method-item">
                  <a
                    [href]="mailto"
                    class="contact-link"
                    [attr.aria-label]="copy().contact.sendEmailAriaPrefix + contactEmail()"
                    data-testid="contact-email"
                  >
                    <span class="contact-icon" aria-hidden="true">@</span>
                    <span>{{ copy().contact.emailLabel }}</span>
                  </a>
                  <button
                    type="button"
                    class="contact-copy-btn"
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

              @if (linkedInUrl(); as url) {
                <li class="contact-method-item">
                  <a
                    [href]="url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="contact-link"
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
                    class="contact-link"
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
      .contact-section {
        padding-block: clamp(1.5rem, 3.5vh, 2.75rem);
      }

      .contact-shell {
        max-width: 720px;
        margin-inline: auto;
        position: relative;
      }

      .contact-card {
        padding: clamp(1.1rem, 2.5vw, 1.65rem) clamp(1.15rem, 3vw, 2rem);
      }

      .contact-divider {
        margin-block: 0.4rem 0.85rem;
      }

      .contact-topic-chips {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0.65rem;
        margin-block-end: 0.85rem;
      }

      .contact-topic-chip {
        min-height: var(--touch-target-min);
        padding: 0.55rem 0.65rem;
        border: 1px solid var(--border-control);
        background: var(--surface-elevated);
        color: var(--ink-primary);
        font-family: var(--font-display);
        font-size: 0.68rem;
        font-weight: 600;
        letter-spacing: 0.12em;
        line-height: 1.3;
        text-transform: uppercase;
        text-align: center;
        cursor: pointer;
        transition: border-color var(--transition-fast), background-color var(--transition-fast), color var(--transition-fast);

        &:hover,
        &:focus-visible {
          border-color: var(--accent-gold-strong);
          color: var(--ink-accent);
        }

        &.is-active {
          border-color: var(--accent-gold-strong);
          background: var(--accent-gold-soft);
          color: var(--surface-inverse);
        }
      }

      .contact-inquiry-banner {
        margin-block-end: 0.85rem;
        padding: 0.75rem 0.95rem;
        border: 1px solid var(--color-gold);
        background: var(--surface-elevated);
      }

      .draft-subject {
        margin: 0 0 0.35rem;
        font-size: 0.88rem;
        line-height: 1.4;
        color: var(--ink-primary);
      }

      .draft-body {
        margin: 0 0 0.75rem;
        font-size: 0.86rem;
        line-height: 1.5;
        color: var(--ink-secondary);
      }

      .inquiry-banner-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        padding-bottom: 0.35rem;
        margin-bottom: 0.45rem;
        border-bottom: 1px solid color-mix(in srgb, var(--color-gold), transparent 55%);
      }

      .inquiry-kicker {
        font-family: var(--font-display);
        font-size: 0.64rem;
        font-weight: 700;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: var(--ink-accent);
      }

      .inquiry-banner-actions {
        display: inline-flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.5rem;
      }

      .inquiry-clear-btn {
        min-height: 45px;
        border: 1px solid var(--border-control);
        background: transparent;
        color: var(--ink-primary);
        padding: 0.35rem 0.75rem;
        font-family: var(--font-display);
        font-size: 0.62rem;
        font-weight: 600;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        cursor: pointer;
        transition: border-color var(--transition-fast), background-color var(--transition-fast), color var(--transition-fast);

        &:hover,
        &:focus-visible {
          border-color: var(--accent-gold-strong);
          background: var(--accent-gold-fill);
          color: var(--ink-on-accent);
        }
      }

      .inquiry-topic {
        margin: 0 0 0.35rem;
        font-family: var(--font-display);
        font-size: 0.82rem;
        font-weight: 700;
        letter-spacing: 0.11em;
        line-height: 1.35;
        text-transform: uppercase;
        color: var(--ink-primary);
      }

      .inquiry-adr-ref {
        font-weight: 600;
        color: var(--ink-accent);
      }

      .inquiry-brief-preview {
        margin: 0 0 0.7rem;
        font-size: 0.86rem;
        line-height: 1.42;
        color: var(--ink-secondary);
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }

      .inquiry-actions {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        gap: 0.6rem;
      }

      .inquiry-direct-btn,
      .inquiry-copy-btn {
        width: 100%;
        min-height: var(--touch-target-min);
        justify-content: center;
        gap: 0.5rem;
        font-size: 0.7rem;
        letter-spacing: 0.13em;
        padding: 0.55rem 0.85rem;
        isolation: isolate;

        svg,
        span {
          position: relative;
          z-index: 1;
        }
      }

      .inquiry-action-icon {
        width: 0.95rem;
        height: 0.95rem;
        flex-shrink: 0;
      }

      .contact-meta-strip {
        margin-block: 0.65rem 0.85rem;
        padding-block: 0.45rem;
        border-block: 1px solid color-mix(in srgb, var(--color-gold), transparent 55%);
        text-align: center;
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: center;
        gap: 0.2rem 0.6rem;
      }

      .contact-availability,
      .contact-languages {
        margin-block-end: 0;
        line-height: 1.35;
      }

      .contact-availability {
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--ink-primary);
      }

      .contact-languages {
        font-size: 0.76rem;
        color: var(--ink-muted);
      }

      .contact-email-fallback-box {
        margin-block: 0 0.75rem;
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
      }

      .contact-recruiter-bar {
        margin-block: 0 0.85rem;
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        align-items: center;
        gap: 0.65rem 0.85rem;
      }

      .contact-email-fallback {
        margin-block: 0;
        padding: 0.55rem 0.85rem;
        border: 1px dashed var(--border-control);
        background: color-mix(in srgb, var(--color-cream-light), transparent 35%);
        text-align: center;
        font-size: 0.82rem;
        line-height: 1.4;
        color: var(--ink-muted);
      }

      .contact-brief-btn {
        width: 100%;
        min-height: var(--touch-target-min);
        padding: 0.55rem 1rem;
        font-size: 0.74rem;
        letter-spacing: 0.14em;
        justify-content: center;
        isolation: isolate;

        span {
          position: relative;
          z-index: 1;
        }
      }

      .contact-actions-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: stretch;
        gap: 0.6rem;
        margin-block-start: 0.25rem;
      }

      .contact-cv-wrapper {
        flex: 1.15 1 180px;
        min-width: 0;
        margin-block-end: 0;
        display: flex;
      }

      .contact-cv-btn {
        width: 100%;
        min-height: var(--touch-target-min);
        gap: 0.45rem;
        padding: 0.5rem 0.7rem;
        font-size: 0.7rem;
        letter-spacing: 0.11em;
        justify-content: center;
        isolation: isolate;

        svg,
        span {
          position: relative;
          z-index: 1;
        }
      }

      .contact-cv-icon {
        width: 0.95rem;
        height: 0.95rem;
        flex-shrink: 0;
      }

      .contact-methods {
        flex: 2 1 320px;
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
        gap: 0.6rem;
        margin-block-start: 0;
        list-style: none;
        padding: 0;
      }

      .contact-method-item {
        display: flex;
        align-items: stretch;
        gap: 0.4rem;
        min-width: 0;
      }

      .contact-link {
        flex: 1;
        min-height: var(--touch-target-min);
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.6rem;
        padding: 0.45rem 0.75rem;
        border: 1px solid var(--border-control);
        text-decoration: none;
        color: var(--color-text);
        font-family: var(--font-display);
        font-size: 0.72rem;
        font-weight: 600;
        letter-spacing: 0.13em;
        text-transform: uppercase;
        border-block-end: 1px solid var(--border-control);
        transition: border-color 0.25s ease, background-color 0.25s ease;

        &:hover {
          border-color: var(--color-gold);
          background: var(--color-cream-light);
        }
      }

      .contact-copy-btn {
        min-width: var(--touch-target-min);
        min-height: var(--touch-target-min);
        background: transparent;
        border: 1px solid var(--border-control);
        color: var(--color-gold-text);
        cursor: pointer;
        padding: 0 0.65rem;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: border-color 0.25s ease, background-color 0.25s ease;

        &:hover {
          border-color: var(--color-gold);
          background: var(--color-cream-light);
        }
      }

      .contact-icon {
        width: 28px;
        aspect-ratio: 1/1;
        display: grid;
        place-items: center;
        background: var(--color-black);
        color: var(--color-gold);
        font-family: var(--font-display);
        font-size: 0.78rem;
        font-weight: 600;
        flex-shrink: 0;

        svg {
          width: 15px;
          height: 15px;
        }
      }

      @media (max-width: 720px) {
        .contact-topic-chips,
        .inquiry-actions {
          grid-template-columns: 1fr;
        }

        .contact-meta-strip {
          flex-direction: column;
          align-items: center;
          gap: 0.2rem;
        }

        .contact-actions-bar {
          flex-direction: column;
        }

        .contact-cv-wrapper,
        .contact-methods {
          flex: 1 1 auto;
          width: 100%;
        }

        .contact-methods {
          grid-template-columns: 1fr;
        }
      }

      @container section-container (max-width: 720px) {
        .contact-topic-chips,
        .inquiry-actions {
          grid-template-columns: 1fr;
        }

        .contact-actions-bar {
          flex-direction: column;
        }

        .contact-cv-wrapper,
        .contact-methods {
          flex: 1 1 auto;
          width: 100%;
        }

        .contact-methods {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class ContactComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly recruiterBriefService = inject(RecruiterBriefService);
  private readonly contactContextService = inject(ContactContextService);
  private readonly playbillService = inject(PlaybillDossierService);
  private readonly localeService = inject(LocaleService);
  private readonly profileService = inject(ProfileService);
  private readonly contactTitle = viewChild<ElementRef<HTMLElement>>('contactTitle');
  private readonly primaryContactAction =
    viewChild<ElementRef<HTMLAnchorElement>>('primaryContactAction');
  private readonly contactSection = viewChild<ElementRef<HTMLElement>>('contactSection');
  private copyResetTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private copyAnnounceTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private briefResetTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private briefAnnounceTimeoutId: ReturnType<typeof setTimeout> | null = null;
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
  readonly cvPath = this.localeService.cvPath;
  readonly copied = signal(false);
  readonly briefCopied = signal(false);
  readonly briefStatusMessage = signal('');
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
      this.clearBriefTimers();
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

  resetDraft(): void {
    this.previousInquiryKey = null;
    this.resetInquiryBriefCopyState();
    this.contactContextService.resetTopic();
    this.announceInquiryBriefStatus(this.copy().contact.draftResetStatus);
  }

  openPlaybill(event: MouseEvent, tab: PlaybillTab = 'brief'): void {
    this.playbillService.open({
      tab,
      trigger: event.currentTarget instanceof HTMLElement ? event.currentTarget : null,
    });
  }

  openPlaybillFromLink(event: MouseEvent, tab: PlaybillTab = 'cv'): void {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    this.openPlaybill(event, tab);
  }

  clearInquiryContext(): void {
    this.previousInquiryKey = null;
    this.resetInquiryBriefCopyState();
    this.contactContextService.clearContext();
    this.focusAfterClearingInquiryContext();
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

  async copyRecruiterBrief(): Promise<void> {
    const copied = await this.recruiterBriefService.copyBrief(
      this.summarySource(),
      undefined,
      this.inquiryContext()
    );
    if (this.isDestroyed) return;

    this.briefCopied.set(copied);
    this.announceBriefStatus(
      copied
        ? this.copy().contact.recruiterBriefCopiedStatus
        : this.copy().contact.recruiterBriefCopyErrorStatus
    );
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

  private announceBriefStatus(message: string): void {
    this.clearBriefTimers();

    if (this.briefStatusMessage() === message) {
      this.briefStatusMessage.set('');
      this.briefAnnounceTimeoutId = setTimeout(() => {
        this.briefAnnounceTimeoutId = null;
        this.briefStatusMessage.set(message);
      }, 0);
    } else {
      this.briefStatusMessage.set(message);
    }

    this.briefResetTimeoutId = setTimeout(() => {
      this.briefResetTimeoutId = null;
      this.briefCopied.set(false);
      this.briefStatusMessage.set('');
    }, 2000);
  }

  private clearBriefTimers(): void {
    if (this.briefAnnounceTimeoutId !== null) {
      clearTimeout(this.briefAnnounceTimeoutId);
      this.briefAnnounceTimeoutId = null;
    }
    if (this.briefResetTimeoutId !== null) {
      clearTimeout(this.briefResetTimeoutId);
      this.briefResetTimeoutId = null;
    }
  }
}
