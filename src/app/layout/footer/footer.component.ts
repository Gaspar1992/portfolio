import { Component, computed, inject } from '@angular/core';
import { LocaleService, ProfileService, UpperCasePipe } from '@core';

@Component({
  selector: 'app-footer',
  imports: [UpperCasePipe],
  template: `
    <footer class="footer-section" data-testid="footer">
      <div class="container">
        <div class="footer-content">
          <div class="footer-brand">
            <span class="footer-name">{{
              profile()?.fullName | uppercase
            }}</span>
            <span class="footer-tagline">{{ profile()?.headline }}</span>
          </div>

          <div class="footer-year">
            <span>{{ copy().footer.estLabel }} {{ careerStartYear() }}</span>
            <span class="footer-divider" aria-hidden="true">|</span>
            <span
              >{{ profile()?.location?.city }},
              {{ profile()?.location?.country }}</span
            >
          </div>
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
    `,
  ],
})
export class FooterComponent {
  profile = inject(ProfileService).profile;
  readonly copy = inject(LocaleService).copy;

  careerStartYear = computed(() => {
    const profileData = this.profile();
    if (!profileData?.experience || profileData.experience.length === 0) {
      return '2017'; // fallback to original hardcoded value
    }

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
