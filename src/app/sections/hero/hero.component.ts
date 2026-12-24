import { Component, computed, inject } from '@angular/core';
import {
  formatProfileLocation,
  KeyboardNavigationService,
  ProfileService,
  UpperCasePipe,
} from '@core';

@Component({
  selector: 'app-hero',
  imports: [UpperCasePipe],
  template: `
    <section
      class="hero-section"
      id="hero"
      aria-label="Main presentation"
      data-testid="hero-section"
    >
      <div class="container">
        <div class="hero-content text-center">
          <div class="film-badge mb-4" aria-hidden="true">
            <span class="film-year">MCMXXVI</span>
            <span class="film-label">PRESENTS</span>
          </div>

          <h1 class="hero-title" data-testid="hero-title">
            <span class="title-line">{{
              profile()?.firstName | uppercase
            }}</span>
            <span class="title-line title-accent">{{
              profile()?.lastName | uppercase
            }}</span>
          </h1>

          <div class="divider-deco mb-4" aria-hidden="true">
            <div class="divider-icon">
              <span>✦</span>
            </div>
          </div>

          <p
            class="hero-subtitle"
            role="doc-subtitle"
            data-testid="hero-headline"
          >
            {{ profile()?.headline }}
          </p>

          @if (profile()?.valueProposition; as valueProp) {
            <p
              class="hero-value-proposition"
              data-testid="hero-value-proposition"
            >
              {{ valueProp }}
            </p>
          }

          @if (locationDisplay(); as locationText) {
            <div
              class="hero-location"
              aria-label="Location"
              data-testid="hero-location"
            >
              <span class="location-icon" aria-hidden="true">◆</span>
              <span>{{ locationText }}</span>
            </div>
          }

          <div
            class="hero-actions mt-4"
            role="navigation"
            aria-label="Main actions"
            data-testid="hero-actions"
          >
            <div class="hero-actions-primary">
              <a
                href="cv-gaspar-rodriguez.pdf"
                download
                class="btn-deco btn-gold hero-btn-primary"
                aria-label="Download CV as PDF"
                data-testid="hero-cv-link"
              >
                <span>✦ Get The Reel (CV)</span>
              </a>
              <button
                type="button"
                (click)="navigateToSection('projects')"
                class="btn-deco hero-btn-secondary"
                aria-label="View featured projects"
                data-testid="hero-projects-link"
              >
                <span>View Projects</span>
              </button>
            </div>

            <div class="hero-actions-tertiary">
              <button
                type="button"
                (click)="navigateToSection('experience')"
                class="hero-tertiary-link"
                aria-label="View my work experience"
                data-testid="hero-experience-link"
              >
                <span>View Experience</span>
              </button>
              <span class="hero-tertiary-separator" aria-hidden="true">◆</span>
              <button
                type="button"
                (click)="navigateToSection('contact')"
                class="hero-tertiary-link"
                aria-label="Get in touch with me"
                data-testid="hero-contact-link"
              >
                <span>Get In Touch</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="scroll-indicator" aria-hidden="true">
        <div class="camera-focus">
          <span class="focus-bracket focus-bracket--tl"></span>
          <span class="focus-bracket focus-bracket--tr"></span>
          <span class="focus-bracket focus-bracket--bl"></span>
          <span class="focus-bracket focus-bracket--br"></span>
          <div class="recording-symbol">▶</div>
        </div>
        <span>SCROLL</span>
      </div>
    </section>
  `,
  styles: [
    `
      .hero-section {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        position: relative;
        padding: 2rem;
      }

      .hero-content {
        max-width: 800px;
        margin-inline: auto;
      }

      .film-badge {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
      }

      .film-year {
        font-family: var(--font-display);
        font-size: 0.9rem;
        letter-spacing: 0.3em;
        color: var(--color-gold-dark);
        border: 1px solid var(--color-gold);
        padding: 0.3rem 1rem;
      }

      .film-label {
        font-family: var(--font-display);
        font-size: 0.7rem;
        letter-spacing: 0.5em;
        color: var(--color-black-soft);
      }

      .hero-title {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }

      .title-line {
        display: block;
      }

      .title-accent {
        color: var(--color-gold-dark);
        font-weight: 900;
      }

      .hero-subtitle {
        font-family: var(--font-heading);
        font-size: clamp(1.05rem, 2.2vw, 1.3rem);
        font-style: italic;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--color-text);
        margin-top: 1rem;
        margin-bottom: 0.5rem;
      }

      .hero-value-proposition {
        font-family: var(--font-body);
        font-size: clamp(0.95rem, 1.8vw, 1.05rem);
        line-height: 1.55;
        color: var(--color-black-soft);
        max-width: 580px;
        margin: 0.4rem auto 0;
      }

      .hero-location {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.45rem;
        font-family: var(--font-display);
        font-size: 0.85rem;
        letter-spacing: 0.2em;
        text-transform: uppercase;
        color: var(--ink-secondary);
        margin-top: 1rem;
      }

      .hero-actions {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.9rem;
        margin-top: 1.75rem;
      }

      .hero-actions-primary {
        display: flex;
        gap: 1rem;
        justify-content: center;
        flex-wrap: wrap;
        width: 100%;
      }

      .hero-btn-primary {
        background: #b59449;
        border-color: #78602c;
        color: #16130f;

        &::before {
          background: #1c1915;
        }

        &:hover,
        &:focus-visible {
          color: #f2ead7;
        }
      }

      .hero-btn-secondary {
        background: var(--surface-elevated);
        border-color: var(--ink-secondary);
        color: var(--ink-primary);

        &::before {
          background: var(--ink-primary);
        }

        &:hover,
        &:focus-visible {
          color: var(--surface-page);
        }
      }

      .hero-actions-tertiary {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 0.5rem 0.9rem;
      }

      .hero-tertiary-link {
        background: transparent;
        border: none;
        padding: 0.45rem 0.35rem;
        font-family: var(--font-display);
        font-size: 0.78rem;
        font-weight: 600;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: var(--ink-secondary);
        cursor: pointer;
        text-underline-offset: 4px;
        transition: color 0.2s ease;

        &:hover,
        &:focus-visible {
          color: var(--color-text);
          text-decoration: underline;
        }
      }

      .hero-tertiary-separator {
        color: var(--color-gold-dark);
        font-size: 0.65rem;
      }

      :host-context([data-theme="noir"]) .hero-btn-primary {
        background: #c9a962;
        border-color: #c9a962;
        color: #0a0a0c;

        &:hover,
        &:focus-visible {
          color: #f0e8d8;
        }
      }

      :host-context([data-theme="noir"]) .hero-btn-secondary {
        background: rgba(24, 24, 31, 0.92);
        border-color: #c9a962;
        color: #f0e8d8;

        &::before {
          background: #c9a962;
        }

        &:hover,
        &:focus-visible {
          color: #0a0a0c;
        }
      }

      :host-context([data-theme="noir"]) .hero-tertiary-link {
        color: #d6cbb8;

        &:hover,
        &:focus-visible {
          color: #f0e8d8;
        }
      }

      .scroll-indicator {
        position: absolute;
        bottom: 2rem;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
      }

      .scroll-indicator span {
        font-family: var(--font-display);
        font-size: 0.7rem;
        letter-spacing: 0.3em;
        color: var(--ink-secondary);
      }

      .camera-focus {
        position: relative;
        width: 40px;
        height: 40px;
        display: flex;
        align-items: center;
        justify-content: center;
        margin-bottom: 0.5rem;
      }

      .focus-bracket {
        position: absolute;
        width: 10px;
        height: 10px;
        border: 1.5px solid var(--color-gold);
        opacity: 0.6;
      }

      .focus-bracket--tl {
        top: 0;
        left: 0;
        border-width: 1.5px 0 0 1.5px;
      }
      .focus-bracket--tr {
        top: 0;
        right: 0;
        border-width: 1.5px 1.5px 0 0;
      }
      .focus-bracket--bl {
        bottom: 0;
        left: 0;
        border-width: 0 0 1.5px 1.5px;
      }
      .focus-bracket--br {
        bottom: 0;
        right: 0;
        border-width: 0 1.5px 1.5px 0;
      }

      .recording-symbol {
        color: var(--color-gold);
        font-size: 1.2rem;
        padding-left: 2px;

        @media (prefers-reduced-motion: no-preference) {
          animation: recBlink 1.5s ease-in-out infinite;
        }
      }

      @keyframes recBlink {
        0%,
        100% {
          opacity: 0.2;
          transform: scale(0.9);
        }
        50% {
          opacity: 1;
          transform: scale(1.1);
        }
      }

      .btn-deco {
        min-height: 48px;
        min-width: 200px;

        span {
          position: relative;
          z-index: 2;
        }
      }

      @media (max-width: 768px) {
        .hero-actions-primary {
          flex-direction: column;
          align-items: center;
        }

        .btn-deco {
          width: 100%;
          max-width: 280px;
        }

        .hero-actions-tertiary {
          gap: 0.35rem 0.6rem;
        }

        .hero-tertiary-link {
          font-size: 0.7rem;
          letter-spacing: 0.14em;
          padding: 0.35rem 0.2rem;
        }

        .scroll-indicator {
          position: static;
          transform: none;
          margin-top: 1.75rem;
        }

        h1 {
          font-size: 2.5rem;
        }
      }

      @media (max-width: 480px) {
        .hero-section {
          padding: 5.5rem 1rem 2rem;
        }

        h1 {
          font-size: 2rem;
        }
      }
    `,
  ],
})
export class HeroComponent {
  profile = inject(ProfileService).profile;
  private keyboardNav = inject(KeyboardNavigationService);

  readonly locationDisplay = computed(() => formatProfileLocation(this.profile()));

  navigateToSection(sectionId: string): void {
    const sections = this.keyboardNav.getAllSections();
    const index = sections.findIndex((s) => s.id === sectionId);
    if (index !== -1) {
      this.keyboardNav.navigateToSection(index);
    }
  }
}
