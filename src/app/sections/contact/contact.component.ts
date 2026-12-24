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
                    aria-label="View LinkedIn profile"
                    data-testid="contact-linkedin"
                  >
                    <span class="contact-icon" aria-hidden="true">in</span>
                    <span>LinkedIn</span>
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
                    aria-label="View GitHub profile"
                    data-testid="contact-github"
                  >
                    <span class="contact-icon" aria-hidden="true">gh</span>
                    <span>GitHub</span>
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
  private readonly destroyRef = inject(DestroyRef);
  private copyResetTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private copyAnnounceTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  profile = inject(ProfileService).profile;
  readonly copied = signal(false);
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
        this.announceCopyStatus('Email address copied to clipboard');
      } catch {
        // Clipboard access may be denied in non-secure or restricted contexts
        if (this.isDestroyed) return;
        this.copied.set(false);
        this.announceCopyStatus('Unable to copy email address');
      }
      return;
    }

    this.copied.set(false);
    this.announceCopyStatus('Unable to copy email address');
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
