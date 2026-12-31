import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import {
  KeyboardNavigationService,
  LocaleService,
  PlaybillDossierService,
  ProfileService,
  UpperCasePipe,
} from '@core';
import { ProductionCreditsComponent } from '@shared/ui/production-credits/production-credits.component';

@Component({
  selector: 'app-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductionCreditsComponent, UpperCasePipe],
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
            @if (locationLabel(); as location) {
              <span class="footer-divider" aria-hidden="true">|</span>
              <span>{{ location }}</span>
            }
          </div>
        </div>

        <div class="footer-actions" data-testid="footer-actions">
          <button
            type="button"
            class="btn-deco btn-gold footer-action-btn"
            aria-haspopup="dialog"
            [attr.aria-controls]="playbillService.isOpen() ? 'playbill-dossier-dialog' : null"
            (click)="openPlaybill($event)"
            data-testid="footer-playbill-btn"
          >
            <span>{{ copy().footer.openPlaybill }}</span>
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
        </div>

        <div class="footer-credits">
          <p>{{ copy().footer.credits }}</p>
          <app-production-credits class="footer-production-credits"></app-production-credits>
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
        padding-block: 2rem 2.5rem;
        padding-inline: 1.5rem;
        border-block-start: 1px solid var(--color-cream-dark);
        margin-block-start: 2rem;
      }

      .footer-content {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.75rem 1.5rem;
        margin-block-end: 1.25rem;
      }

      .footer-actions {
        display: flex;
        justify-content: center;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.75rem 1rem;
        margin-block-end: 1.5rem;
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
        border-color: var(--border-control-gold);
      }

      .footer-brand {
        display: flex;
        flex-direction: column;
        min-width: 0;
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
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.45rem;
        font-family: var(--font-display);
        font-size: 0.8rem;
        letter-spacing: 0.15em;
        color: var(--color-bronze);
      }

      .footer-credits {
        text-align: center;
        padding-block-start: 1.5rem;
        border-block-start: 1px solid var(--color-cream-dark);
        color: var(--color-text-muted);
        font-style: italic;
        font-size: 0.9rem;
      }

      .footer-production-credits {
        margin-block: 1.5rem 1.75rem;
      }

      .footer-film {
        font-family: var(--font-display);
        font-style: normal;
        letter-spacing: 0.3em;
        color: var(--color-gold-text);
        margin-block-start: 0.75rem;
        font-weight: 600;
      }
    `,
  ],
})
export class FooterComponent {
  private readonly keyboardNav = inject(KeyboardNavigationService);
  protected readonly playbillService = inject(PlaybillDossierService);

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

  openPlaybill(event: MouseEvent): void {
    this.playbillService.open({
      tab: 'brief',
      trigger: event.currentTarget instanceof HTMLElement ? event.currentTarget : null,
    });
  }
}
