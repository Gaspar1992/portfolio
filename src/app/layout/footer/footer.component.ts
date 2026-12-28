import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import {
  KeyboardNavigationService,
  LocaleService,
  ProfileService,
  RecruiterBriefService,
  UpperCasePipe,
} from '@core';

@Component({
  selector: 'app-footer',
  imports: [UpperCasePipe],
  template: `
    <footer class="footer-section" data-testid="footer">
      <div class="container">
        <div class="footer-content">
          <div class="footer-brand">
            <span class="footer-name">{{
              shell()?.fullName | uppercase
            }}</span>
            <span class="footer-tagline">{{ shell()?.headline }}</span>
          </div>

          <div class="footer-year">
            <span>{{ copy().footer.estLabel }} {{ careerStartYear() }}</span>
            <span class="footer-divider" aria-hidden="true">|</span>
            <span
              >{{ shell()?.location?.city }},
              {{ shell()?.location?.country }}</span
            >
          </div>
        </div>

        <div class="footer-actions" data-testid="footer-actions">
          <a
            href="{{ localeService.cvPath() }}"
            download
            class="btn-deco btn-gold footer-action-btn"
            data-testid="footer-cv-link"
          >
            <span>{{ copy().footer.downloadCv }}<span class="sr-only">{{ copy().footer.downloadCvSr }}</span></span>
          </a>
          @if (shell()?.linkedInUrl; as linkedInUrl) {
            <a
              [href]="linkedInUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-deco footer-action-btn"
              data-testid="footer-linkedin-link"
            >
              <span>LinkedIn<span class="sr-only">{{ copy().footer.linkedinSr }}</span></span>
            </a>
          }
          <button
            type="button"
            class="btn-deco footer-action-btn"
            (click)="copyRecruiterBrief()"
            data-testid="footer-copy-brief"
          >
            <span>{{ briefCopied() ? copy().contact.recruiterBriefCopied : copy().contact.copyRecruiterBrief }}</span>
          </button>
          <button
            type="button"
            class="btn-deco footer-action-btn footer-top-btn"
            (click)="scrollToTop()"
            data-testid="footer-back-to-top"
          >
            <span aria-hidden="true">↺</span>
            <span>{{ copy().footer.rewindReel }}<span class="sr-only">{{ copy().footer.rewindReelSr }}</span></span>
          </button>
          <span
            class="sr-only"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            data-testid="footer-brief-status"
          >{{ briefStatusMessage() }}</span>
        </div>

        <div class="footer-credits">
          <p>{{ copy().footer.credits }}</p>
          <p class="footer-film" data-testid="footer-end">{{ copy().footer.theEnd }}</p>
        </div>
      </div>
    </footer>
  `,
  styles: [
    `
      :host {
        display: block;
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
        margin-block-end: 2rem;
      }

      .footer-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        align-items: center;
        gap: 0.75rem;
        margin-block-end: 2.25rem;
      }

      .footer-action-btn {
        min-height: 44px;
        padding: 0.65rem 1.25rem;
        font-size: 0.74rem;
        letter-spacing: 0.14em;
        gap: 0.45rem;
        isolation: isolate;
        scroll-margin-block: 6rem;

        span:not(.sr-only) {
          position: relative;
          z-index: 1;
        }
      }

      .footer-top-btn {
        border-color: color-mix(in srgb, var(--color-gold), transparent 30%);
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

      @media (max-width: 640px) {
        .footer-actions {
          flex-direction: column;
          align-items: stretch;
        }

        .footer-action-btn {
          width: 100%;
        }
      }
    `,
  ],
})
export class FooterComponent {
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly recruiterBriefService = inject(RecruiterBriefService);
  private readonly destroyRef = inject(DestroyRef);
  private briefResetTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private briefAnnounceTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  shell = inject(ProfileService).shell;
  readonly localeService = inject(LocaleService);
  readonly copy = this.localeService.copy;
  readonly briefCopied = signal(false);
  readonly briefStatusMessage = signal('');

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.clearBriefTimers();
    });
  }

  careerStartYear = computed(() => {
    const startYear = this.shell()?.careerStartYear;
    return startYear !== null && startYear !== undefined ? String(startYear) : '2017';
  });

  async copyRecruiterBrief(): Promise<void> {
    const copied = await this.recruiterBriefService.copyBrief(this.shell());
    if (this.isDestroyed) return;

    this.briefCopied.set(copied);
    this.announceBriefStatus(
      copied
        ? this.copy().contact.recruiterBriefCopiedStatus
        : this.copy().contact.recruiterBriefCopyErrorStatus
    );
  }

  scrollToTop(): void {
    this.keyboardNav.navigateToSection(0);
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
