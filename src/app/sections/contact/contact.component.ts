import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { ProfileService, UpperCasePipe } from '@core';

@Component({
  selector: 'app-contact',
  imports: [UpperCasePipe],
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
            <h2 class="text-center" id="contact-title">Get In Touch</h2>

            <div class="divider-deco mb-4" aria-hidden="true">
              <div class="divider-icon">
                <span aria-hidden="true">✉</span>
              </div>
            </div>

            <p class="text-center contact-text">
              Open to collaborations on challenging projects. Currently
              accepting new opportunities in architecture and frontend
              engineering.
            </p>

            <div class="contact-meta-strip" data-testid="contact-meta-strip">
              <p class="contact-availability" data-testid="contact-availability">
                Alicante, Spain · CET · Remote / Hybrid
              </p>
              @if (formattedLanguages()) {
                <p class="contact-languages" data-testid="contact-languages">
                  Languages: {{ formattedLanguages() }}
                </p>
              }
            </div>

            <div class="contact-cv-wrapper">
              <a
                href="cv-gaspar-rodriguez.pdf"
                download
                class="btn-deco btn-gold contact-cv-btn"
                aria-label="Download CV as PDF"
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
                <span>Download CV (PDF)</span>
              </a>
            </div>

            <ul
              class="contact-methods"
              aria-label="Contact methods"
              data-testid="contact-methods"
            >
              @if (profile()?.contactInfo?.email; as email) {
                <li class="contact-method-item contact-method-item--email">
                  <a
                    [href]="'mailto:' + email"
                    class="contact-link contact-link--embedded"
                    [attr.aria-label]="'Send email to ' + email"
                    data-testid="contact-email"
                  >
                    <span class="contact-icon" aria-hidden="true">@</span>
                    <span class="contact-link-meta">
                      <span class="contact-label">Email</span>
                      <span
                        class="contact-value"
                        data-testid="contact-email-value"
                        >{{ email }}</span
                      >
                    </span>
                  </a>
                  <button
                    type="button"
                    class="contact-copy-btn"
                    [class.is-copied]="copied()"
                    (click)="copyEmail(email)"
                    aria-label="Copy email address"
                    [attr.title]="
                      copied() ? 'Copied!' : 'Copy email to clipboard'
                    "
                    data-testid="contact-copy-email"
                  >
                    {{ copied() ? 'Copied' : 'Copy' }}
                  </button>
                  <span
                    class="sr-only"
                    role="status"
                    aria-live="polite"
                    data-testid="contact-copy-status"
                    >{{
                      copied() ? 'Email address copied to clipboard' : ''
                    }}</span
                  >
                </li>
              }

              @if (profile()?.linkedInUrl; as linkedInUrl) {
                <li class="contact-method-item">
                  <a
                    [href]="linkedInUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="contact-link"
                    aria-label="View LinkedIn profile"
                    data-testid="contact-linkedin"
                  >
                    <span class="contact-icon" aria-hidden="true">IN</span>
                    <span class="contact-link-meta">
                      <span class="contact-label">LinkedIn</span>
                      <span
                        class="contact-value"
                        data-testid="contact-linkedin-value"
                        >{{ formatDisplayUrl(linkedInUrl) }}</span
                      >
                    </span>
                    <span class="contact-external-arrow" aria-hidden="true"
                      >↗</span
                    >
                  </a>
                </li>
              }

              @if (profile()?.contactInfo?.github; as githubUrl) {
                <li class="contact-method-item">
                  <a
                    [href]="githubUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="contact-link"
                    aria-label="View GitHub profile"
                    data-testid="contact-github"
                  >
                    <span class="contact-icon" aria-hidden="true">GH</span>
                    <span class="contact-link-meta">
                      <span class="contact-label">GitHub</span>
                      <span
                        class="contact-value"
                        data-testid="contact-github-value"
                        >{{ formatDisplayUrl(githubUrl) }}</span
                      >
                    </span>
                    <span class="contact-external-arrow" aria-hidden="true"
                      >↗</span
                    >
                  </a>
                </li>
              }
            </ul>
          </div>
        </div>
      </div>
    </section>

    <footer class="footer-section" data-testid="footer">
      <div class="container">
        <div class="footer-content">
          <div class="footer-brand">
            <span class="footer-name">{{
              profile()?.fullName | uppercase
            }}</span>
            <span class="footer-tagline">{{ profile()?.headline }}</span>
          </div>

          <div class="footer-year" aria-label="Footer information">
            <span>Est. {{ careerStartYear() }}</span>
            <span class="footer-divider" aria-hidden="true">|</span>
            <span
              >{{ profile()?.location?.city }},
              {{ profile()?.location?.country }}</span
            >
          </div>
        </div>

        <div class="footer-credits">
          <p>Designed in the style of the Golden Age of Cinema</p>
          <p
            class="footer-film"
            aria-label="End of portfolio"
            data-testid="footer-end"
          >
            THE END
          </p>
        </div>
      </div>
    </footer>
  `,
  styles: [
    `
      .contact-shell {
        max-width: 600px;
        margin-inline: auto;
        position: relative;
      }

      .contact-card {
        padding: clamp(1.25rem, 4vw, 2.25rem);
      }

      .contact-text {
        font-size: 1rem;
        line-height: 1.5;
        color: var(--color-black-soft);
        margin: 0 auto;
        max-width: 34rem;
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
        color: var(--color-text);
      }

      .contact-languages {
        font-size: 0.8rem;
        color: var(--color-text-muted);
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

      .contact-methods {
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
        list-style: none;
        padding: 0;
      }

      .contact-method-item {
        display: flex;
        align-items: center;
      }

      .contact-method-item--email,
      .contact-link {
        border: 1px solid color-mix(in srgb, var(--color-gold), transparent 55%);
        background: var(--color-cream-light);
        transition: border-color 0.25s ease;
      }

      .contact-method-item--email {
        padding-inline-end: 0.8rem;
        gap: 0.75rem;

        &:hover {
          border-color: var(--color-gold);
        }
      }

      .contact-link {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 0.85rem;
        padding: 0.65rem 0.85rem;
        text-decoration: none;
        color: var(--color-text);

        &:hover {
          border-color: var(--color-gold);
          color: var(--color-text);

          .contact-value,
          .contact-external-arrow {
            color: var(--color-gold-dark);
          }

          .contact-external-arrow {
            transform: translate(2px, -2px);
          }
        }
      }

      .contact-link--embedded {
        border: none;
        background: transparent;
      }

      .contact-link-meta {
        display: flex;
        flex-direction: column;
        min-width: 0;
        flex: 1;
        line-height: 1.3;
      }

      .contact-label {
        font-family: var(--font-display);
        font-size: 0.64rem;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: var(--color-gold-text);
      }

      .contact-value {
        font-size: 0.88rem;
        font-weight: 500;
        color: var(--color-text);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .contact-external-arrow {
        font-size: 0.95rem;
        color: var(--color-gold-text);
        flex-shrink: 0;
        transition: transform 0.2s ease, color 0.2s ease;
      }

      .contact-copy-btn {
        background: var(--color-white);
        border: 1px solid color-mix(in srgb, var(--color-gold), transparent 35%);
        color: var(--color-gold-text);
        font-family: var(--font-display);
        font-size: 0.68rem;
        font-weight: 600;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        cursor: pointer;
        padding: 0.38rem 0.75rem;
        flex-shrink: 0;
        transition: background-color 0.2s ease, color 0.2s ease;

        &:hover,
        &.is-copied {
          border-color: var(--color-gold);
          background: var(--color-gold);
          color: var(--color-white);
        }
      }

      .contact-icon {
        width: 36px;
        aspect-ratio: 1;
        display: grid;
        place-items: center;
        background: var(--color-black);
        color: var(--color-gold-light);
        border: 1px solid color-mix(in srgb, var(--color-gold), transparent 60%);
        font-family: var(--font-display);
        font-size: 0.78rem;
        font-weight: 600;
        flex-shrink: 0;
      }

      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      .footer-section {
        padding: 4rem 2rem;
        border-block-start: 1px solid var(--color-cream-dark);
        margin-block-start: 4rem;
      }

      .footer-content {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 1rem;
        margin-block-end: 2.5rem;
      }

      .footer-brand {
        display: flex;
        flex-direction: column;
      }

      .footer-name {
        font-family: var(--font-display);
        font-size: 1rem;
        letter-spacing: 0.2em;
        color: var(--color-text);
      }

      .footer-tagline {
        font-size: 0.9rem;
        font-style: italic;
        color: var(--color-bronze);
      }

      .footer-year {
        font-family: var(--font-display);
        font-size: 0.8rem;
        letter-spacing: 0.15em;
        color: var(--color-bronze);
      }

      .footer-credits {
        text-align: center;
        padding-block-start: 2rem;
        border-block-start: 1px solid var(--color-cream-dark);
        color: var(--color-text-muted);
        font-style: italic;
        font-size: 0.9rem;
      }

      .footer-film {
        font-family: var(--font-display);
        font-style: normal;
        letter-spacing: 0.3em;
        color: var(--color-gold-text);
        margin-block-start: 0.75rem;
        font-weight: 600;
      }

      @container section-container (max-width: 520px) {
        .contact-method-item--email {
          flex-wrap: wrap;
          padding-inline-end: 0;
          padding-block-end: 0.65rem;
          gap: 0.35rem;
        }

        .contact-copy-btn {
          margin-inline: 0.85rem;
          width: calc(100% - 1.7rem);
        }

        .contact-value {
          font-size: 0.76rem;
          white-space: normal;
          overflow-wrap: anywhere;
        }
      }
    `,
  ],
})
export class ContactComponent {
  profile = inject(ProfileService).profile;
  private readonly destroyRef = inject(DestroyRef);
  private copyTimerId: ReturnType<typeof setTimeout> | null = null;

  readonly copied = signal(false);

  readonly formattedLanguages = computed(() => {
    const languages = this.profile()?.languages ?? [];
    if (languages.length === 0) return '';
    return languages
      .map((item) =>
        /native/i.test(item.proficiency) ? `${item.language} (Native)` : item.language
      )
      .join(' · ');
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.copyTimerId !== null) {
        clearTimeout(this.copyTimerId);
      }
    });
  }

  formatDisplayUrl(url: string): string {
    return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '');
  }

  async copyEmail(email: string): Promise<void> {
    if (!email) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(email);
        this.copied.set(true);
        if (this.copyTimerId !== null) {
          clearTimeout(this.copyTimerId);
        }
        this.copyTimerId = setTimeout(() => {
          this.copied.set(false);
          this.copyTimerId = null;
        }, 2000);
      } catch {
        // Clipboard access may be denied in non-secure or restricted contexts
      }
    }
  }

  careerStartYear = computed(() => {
    const profileData = this.profile();
    if (!profileData?.experience || profileData.experience.length === 0) {
      return '2017'; // fallback to original hardcoded value
    }

    // Find the earliest start date from all experiences
    const earliestYear = Math.min(
      ...profileData.experience
        .map((exp) => new Date(exp.startDate).getFullYear())
        .filter((year) => Number.isNaN(year) === false)
    );

    return earliestYear.toString();
  });
}
