import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { LocaleService, ProfileService } from '@core';
import { SectionCopyLinkComponent } from '@layout';

@Component({
  selector: 'app-contact',
  imports: [SectionCopyLinkComponent],
  template: `
    <section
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
              <h2 class="text-center" id="contact-title">{{ copy().contact.title }}</h2>
              <app-section-copy-link
                sectionId="contact"
                [sectionLabel]="copy().contact.title" />
            </div>

            <div class="divider-deco mb-4" aria-hidden="true">
              <div class="divider-icon">
                <span aria-hidden="true">✉</span>
              </div>
            </div>

            <p class="text-center contact-text">
              {{ copy().contact.introText }}
            </p>

            <div class="contact-meta-strip" data-testid="contact-meta-strip">
              <p class="contact-availability" data-testid="contact-availability">
                {{ profile()?.locationDisplay || copy().contact.fallbackAvailability }}
              </p>
              @if (formattedLanguages()) {
                <p class="contact-languages" data-testid="contact-languages">
                  {{ copy().contact.languagesLabel }} {{ formattedLanguages() }}
                </p>
              }
            </div>

            <div class="contact-cv-wrapper">
              <a
                [href]="cvPath()"
                download
                class="btn-deco btn-gold contact-cv-btn"
                data-testid="contact-cv-download"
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

            @if (!profile()?.contactInfo?.email) {
              <p class="contact-email-fallback" data-testid="contact-email-fallback">
                {{ copy().contact.emailFallback }}
              </p>
            }

            <ul
              class="contact-methods"
              [attr.aria-label]="copy().contact.methodsAriaLabel"
              data-testid="contact-methods"
            >
              @if (profile()?.contactInfo?.email) {
                <li class="contact-method-item">
                  <a
                    [href]="'mailto:' + profile()?.contactInfo?.email"
                    class="contact-link"
                    [attr.aria-label]="
                      copy().contact.sendEmailAriaPrefix + profile()?.contactInfo?.email
                    "
                    data-testid="contact-email"
                  >
                    <span class="contact-icon" aria-hidden="true">@</span>
                    <span>{{ copy().contact.emailLabel }}</span>
                  </a>
                  <button
                    type="button"
                    class="contact-copy-btn"
                    (click)="copyEmail(profile()?.contactInfo?.email ?? '')"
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

              @if (profile()?.linkedInUrl) {
                <li class="contact-method-item">
                  <a
                    [href]="profile()?.linkedInUrl"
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

              @if (profile()?.contactInfo?.github) {
                <li class="contact-method-item">
                  <a
                    [href]="profile()?.contactInfo?.github"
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
    </section>
  `,
  styles: [
    `
      .contact-shell {
        max-width: 600px;
        margin-inline: auto;
        position: relative;
      }

      .contact-card {
        padding: clamp(1.5rem, 5vw, 3rem);
      }

      .contact-text {
        font-size: 1.1rem;
        color: var(--color-black-soft);
      }

      .contact-meta-strip {
        margin-block: 1.15rem;
        padding-block: 0.7rem;
        border-block: 1px solid color-mix(in srgb, var(--color-gold), transparent 55%);
        text-align: center;
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
      }

      .contact-availability,
      .contact-languages {
        margin-block-end: 0;
        line-height: 1.4;
      }

      .contact-availability {
        font-size: 0.85rem;
        font-weight: 600;
        color: var(--ink-primary);
      }

      .contact-languages {
        font-size: 0.8rem;
        color: var(--ink-muted);
      }

      .contact-cv-wrapper {
        margin-block-end: 1rem;
      }

      .contact-cv-btn {
        width: 100%;
        gap: 0.6rem;
        padding: 0.8rem 1.25rem;
        font-size: 0.78rem;
        letter-spacing: 0.16em;
        justify-content: center;
        isolation: isolate;

        svg,
        span {
          position: relative;
          z-index: 1;
        }
      }

      .contact-cv-icon {
        width: 1rem;
        height: 1rem;
        flex-shrink: 0;
      }

      .contact-email-fallback {
        margin-block: 1rem 0;
        padding: 0.75rem 1rem;
        border: 1px dashed var(--border-control);
        background: color-mix(in srgb, var(--color-cream-light), transparent 35%);
        text-align: center;
        font-size: 0.85rem;
        line-height: 1.45;
        color: var(--ink-muted);
      }

      .contact-methods {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        margin-block-start: 2rem;
        list-style: none;
        padding: 0;
      }

      .contact-method-item {
        display: flex;
        align-items: stretch;
        gap: 0.5rem;
      }

      .contact-link {
        flex: 1;
        display: flex;
        align-items: center;
        gap: 1rem;
        padding: 1rem;
        border: 1px solid var(--border-control);
        text-decoration: none;
        color: var(--color-text);
        border-block-end: 1px solid var(--border-control);
        transition: border-color 0.25s ease, background-color 0.25s ease;

        &:hover {
          border-color: var(--color-gold);
          background: var(--color-cream-light);
        }
      }

      .contact-copy-btn {
        background: transparent;
        border: 1px solid var(--border-control);
        color: var(--color-gold-text);
        cursor: pointer;
        padding: 0 1rem;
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
        width: 40px;
        aspect-ratio: 1/1;
        display: grid;
        place-items: center;
        background: var(--color-black);
        color: var(--color-gold);
        font-family: var(--font-display);
        font-size: 0.85rem;
        font-weight: 600;
        flex-shrink: 0;
      }

      @container section-container (max-width: 720px) {
        .contact-link {
          flex-direction: column;
          text-align: center;
          span:last-child {
            word-break: break-all;
          }
        }
      }
    `,
  ],
})
export class ContactComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly localeService = inject(LocaleService);
  private copyResetTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private copyAnnounceTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  profile = inject(ProfileService).profile;
  readonly copy = this.localeService.copy;
  readonly cvPath = this.localeService.cvPath;
  readonly copied = signal(false);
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
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.clearCopyTimers();
    });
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
