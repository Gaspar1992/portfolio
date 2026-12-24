import { Component, computed, inject, signal } from '@angular/core';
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

            <ul
              class="contact-methods"
              aria-label="Contact methods"
              data-testid="contact-methods"
            >
              @if (profile()?.contactInfo?.email) {
                <li class="contact-method-item">
                  <a
                    [href]="'mailto:' + profile()?.contactInfo?.email"
                    class="contact-link"
                    [attr.aria-label]="
                      'Send email to ' + profile()?.contactInfo?.email
                    "
                    data-testid="contact-email"
                  >
                    <span class="contact-icon" aria-hidden="true">@</span>
                    <span>Email</span>
                  </a>
                  <button
                    type="button"
                    class="contact-copy-btn"
                    (click)="copyEmail(profile()?.contactInfo?.email ?? '')"
                    aria-label="Copy email address"
                    [attr.title]="copied() ? 'Copied!' : 'Copy email to clipboard'"
                    data-testid="contact-copy-email"
                  >
                    <span class="contact-icon" aria-hidden="true">{{ copied() ? '✓' : '⎘' }}</span>
                  </button>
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
                    <span>LinkedIn<span class="sr-only"> profile</span></span>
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
                    <span>GitHub<span class="sr-only"> profile</span></span>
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
        padding: clamp(1.5rem, 5vw, 3rem);
      }

      .contact-text {
        font-size: 1.1rem;
        color: var(--color-black-soft);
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
        border: 1px solid var(--color-cream-dark);
        text-decoration: none;
        color: var(--color-text);
        border-block-end: 1px solid var(--color-cream-dark);
        transition: border-color 0.25s ease, background-color 0.25s ease;

        &:hover {
          border-color: var(--color-gold);
          background: var(--color-cream-light);
        }
      }

      .contact-copy-btn {
        background: transparent;
        border: 1px solid var(--color-cream-dark);
        color: var(--color-gold);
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

      .footer-section {
        padding-block: 4rem;
        padding-inline: 2rem;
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
        font-family: var(--font-body);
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
  profile = inject(ProfileService).profile;
  readonly copied = signal(false);

  async copyEmail(email: string): Promise<void> {
    if (!email) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(email);
        this.copied.set(true);
        setTimeout(() => this.copied.set(false), 2000);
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

    // Find the earliest valid start date from all experiences
    const validYears = profileData.experience
      .map((exp) => {
        if (!exp.startDate || typeof exp.startDate !== 'string' || !exp.startDate.trim()) {
          return null;
        }
        const parsed = new Date(exp.startDate);
        return Number.isNaN(parsed.getTime()) ? null : parsed.getUTCFullYear();
      })
      .filter((year): year is number => year !== null);

    if (validYears.length === 0) {
      return '2017';
    }

    return Math.min(...validYears).toString();
  });
}
