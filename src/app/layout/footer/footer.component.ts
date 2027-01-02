import { Component, computed, inject } from '@angular/core';
import { KeyboardNavigationService, LocaleService, ProfileService, UpperCasePipe } from '@core';
import { PlaybillTriggerButtonComponent } from '@shared/ui/playbill-trigger-button/playbill-trigger-button.component';
import { ProductionCreditsComponent } from '@shared/ui/production-credits/production-credits.component';

@Component({
  selector: 'app-footer',
  imports: [PlaybillTriggerButtonComponent, ProductionCreditsComponent, UpperCasePipe],
  template: `
    <footer class="footer-section" data-testid="footer">
      <div class="container">
        <div
          class="film-strip-separator footer-intertitle"
          aria-hidden="true"
          data-testid="act-intertitle-VIII"
        >
          <span class="intertitle-sprocket"></span>
          <span class="intertitle-rule"></span>
          <span class="intertitle-label"
            >{{ copy().app.actLabel }} VIII • {{ copy().app.finaleLabel }}</span
          >
          <span class="intertitle-rule"></span>
          <span class="intertitle-sprocket"></span>
        </div>

        <div class="footer-colophon" data-testid="footer-colophon">
          <span class="colophon-corner colophon-corner--tl" aria-hidden="true"></span>
          <span class="colophon-corner colophon-corner--tr" aria-hidden="true"></span>
          <span class="colophon-corner colophon-corner--bl" aria-hidden="true"></span>
          <span class="colophon-corner colophon-corner--br" aria-hidden="true"></span>

          <div class="footer-colophon-inner">
            <p class="footer-era-seal" data-testid="footer-era-seal">{{ copy().app.endBadge }}</p>

            <p class="footer-film" data-testid="footer-end">{{ copy().footer.theEnd }}</p>

            <div class="footer-ornament" aria-hidden="true">
              <span class="footer-ornament-rule"></span>
              <span class="footer-ornament-star">✦</span>
              <span class="footer-ornament-rule"></span>
            </div>

            <div class="footer-brand">
              <span class="footer-name">{{ shell()?.fullName | uppercase }}</span>
              <span class="footer-tagline">{{ shell()?.headline }}</span>
            </div>

            <div class="footer-year">
              <span>{{ copy().footer.estLabel }} {{ careerStartYear() }}</span>
              @if (locationLabel(); as location) {
                <span class="footer-divider" aria-hidden="true">|</span>
                <span>{{ location }}</span>
              }
            </div>

            <div class="footer-actions" data-testid="footer-actions">
              <app-playbill-trigger-button
                tab="brief"
                buttonClass="btn-deco btn-gold footer-action-btn"
                testId="footer-playbill-btn"
              >
                <span>{{ copy().footer.openPlaybill }}</span>
              </app-playbill-trigger-button>
              <button
                type="button"
                class="btn-deco footer-action-btn footer-top-btn"
                (click)="scrollToTop()"
                data-testid="footer-back-to-top"
              >
                <span aria-hidden="true">↺</span>
                <span
                  >{{ copy().footer.rewindReel
                  }}<span class="sr-only">{{ copy().footer.rewindReelSr }}</span></span
                >
              </button>
            </div>

            <div class="footer-credits">
              <p class="footer-caption">{{ copy().footer.credits }}</p>
              <app-production-credits class="footer-production-credits"></app-production-credits>
            </div>
          </div>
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
        padding-block: 0.5rem 2.75rem;
      }

      .footer-intertitle {
        margin-block: 0 1.75rem;
        padding-inline: 0;
      }

      .footer-colophon {
        position: relative;
        max-width: 720px;
        margin-inline: auto;
        padding: 0.4rem;
        background: var(--surface-elevated);
        border: 1px solid var(--border-control-gold);
        box-shadow: var(--shadow-sm);
      }

      .footer-colophon-inner {
        border: 1px solid color-mix(in srgb, var(--color-gold) 45%, transparent);
        padding: clamp(1.75rem, 4vw, 2.5rem) clamp(1.25rem, 4vw, 2.5rem);
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
      }

      .colophon-corner {
        position: absolute;
        width: 10px;
        height: 10px;
        border-color: var(--border-control-gold-strong);
        border-style: solid;
        border-width: 0;
        pointer-events: none;
      }

      .colophon-corner--tl {
        top: 4px;
        left: 4px;
        border-top-width: 1.5px;
        border-left-width: 1.5px;
      }

      .colophon-corner--tr {
        top: 4px;
        right: 4px;
        border-top-width: 1.5px;
        border-right-width: 1.5px;
      }

      .colophon-corner--bl {
        bottom: 4px;
        left: 4px;
        border-bottom-width: 1.5px;
        border-left-width: 1.5px;
      }

      .colophon-corner--br {
        bottom: 4px;
        right: 4px;
        border-bottom-width: 1.5px;
        border-right-width: 1.5px;
      }

      .footer-era-seal {
        margin: 0;
        font: 600 0.65rem / 1.3 var(--font-display);
        letter-spacing: 0.28em;
        text-transform: uppercase;
        color: var(--ink-accent);
      }

      .footer-film {
        margin: 0.5rem 0 0;
        font: 700 clamp(1.65rem, 4vw, 2.25rem) / 1.15 var(--font-display);
        letter-spacing: 0.22em;
        text-transform: uppercase;
        color: var(--ink-primary);
      }

      .footer-ornament {
        width: min(10rem, 60%);
        margin-block: 1rem 1.1rem;
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }

      .footer-ornament-rule {
        flex: 1;
        height: 1px;
        background: var(--border-control-gold);
      }

      .footer-ornament-star {
        color: var(--ink-accent);
        font-size: 0.75rem;
        line-height: 1;
      }

      .footer-brand {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.25rem;
        min-width: 0;
      }

      .footer-name {
        font-family: var(--font-display);
        font-size: clamp(0.88rem, 2.2vw, 1.05rem);
        font-weight: 600;
        letter-spacing: 0.2em;
        color: var(--ink-primary);
      }

      .footer-tagline {
        font-family: var(--font-body);
        font-size: 0.94rem;
        font-style: italic;
        color: var(--ink-muted);
      }

      .footer-year {
        margin-block-start: 0.5rem;
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        align-items: center;
        gap: 0.45rem;
        font-family: var(--font-display);
        font-size: 0.72rem;
        letter-spacing: 0.16em;
        color: var(--ink-bronze);
      }

      .footer-actions {
        width: 100%;
        max-width: 440px;
        margin-block: 1.5rem 1.25rem;
        display: flex;
        justify-content: center;
        align-items: stretch;
        flex-wrap: wrap;
        gap: 0.65rem 0.85rem;
      }

      :host ::ng-deep .footer-action-btn {
        min-height: 44px;
        padding: 0.7rem 1.35rem;
        font-size: 0.74rem;
        letter-spacing: 0.16em;
        gap: 0.45rem;
        isolation: isolate;
        scroll-margin-block: 6rem;

        span:not(.sr-only) {
          position: relative;
          z-index: 1;
        }
      }

      .footer-top-btn {
        border-color: var(--border-control-gold);
      }

      .footer-credits {
        width: 100%;
        text-align: center;
        color: var(--ink-muted);
        font-style: italic;
        font-size: 0.88rem;
      }

      .footer-caption {
        margin: 0;
        font-size: 0.88rem;
        line-height: 1.5;
        color: var(--ink-muted);
      }

      .footer-production-credits {
        margin-block-start: 1.25rem;
      }

      @media (max-width: 640px) {
        .footer-actions {
          flex-direction: column;
        }

        .footer-actions app-playbill-trigger-button,
        :host ::ng-deep .footer-action-btn {
          width: 100%;
        }
      }
    `,
  ],
})
export class FooterComponent {
  private readonly keyboardNav = inject(KeyboardNavigationService);

  shell = inject(ProfileService).shell;
  readonly copy = inject(LocaleService).copy;

  careerStartYear = computed(() => {
    const startYear = this.shell()?.careerStartYear;
    return startYear !== null && startYear !== undefined ? String(startYear) : '2017';
  });

  locationLabel = computed(() =>
    [this.shell()?.location?.city, this.shell()?.location?.country]
      .filter((part): part is string => Boolean(part?.trim()))
      .join(', ')
  );

  scrollToTop(): void {
    this.keyboardNav.navigateToSection(0);
  }
}
