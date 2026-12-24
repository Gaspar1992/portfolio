import { Component, inject, signal } from '@angular/core';
import { ProfileService } from '@core';

@Component({
  selector: 'app-contact',
  imports: [],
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
}
