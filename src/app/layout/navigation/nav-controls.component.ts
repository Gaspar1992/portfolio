import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { type Locale, LocaleService } from '@core';
import { LocaleToggleGroupComponent } from '@shared/ui/locale-toggle-group/locale-toggle-group.component';
import { PlaybillTriggerButtonComponent } from '@shared/ui/playbill-trigger-button/playbill-trigger-button.component';

@Component({
  selector: 'app-nav-controls',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LocaleToggleGroupComponent, PlaybillTriggerButtonComponent],
  template: `
    <div class="nav-view-mode">
      <app-locale-toggle-group
        variant="nav"
        [showSeparator]="true"
        [selectedLocale]="locale()"
        [groupAriaLabel]="copy().nav.languageSwitcherAriaLabel"
        [enTitle]="copy().nav.switchToEnglishAriaLabel"
        [esTitle]="copy().nav.switchToSpanishAriaLabel"
        groupTestId="lang-switcher"
        enTestId="lang-switch-en"
        esTestId="lang-switch-es"
        (localeSelect)="localeSelect.emit($event)"
      />
      <app-playbill-trigger-button
        tab="brief"
        buttonClass="nav-cv-link deco-btn deco-btn--primary deco-btn--compact"
        testId="nav-cv-link"
      >
        {{ copy().nav.downloadCv }}
      </app-playbill-trigger-button>
      @if (showEffectsToggle()) {
        <button
          class="effects-toggle deco-btn deco-btn--compact"
          type="button"
          (click)="effectsToggle.emit()"
          [attr.aria-label]="effectsPaused() ? copy().nav.resumeEffects : copy().nav.pauseEffects"
          [attr.title]="effectsPaused() ? copy().nav.resumeEffects : copy().nav.pauseEffects"
        >
          <span aria-hidden="true">{{ effectsPaused() ? '▶' : '⏸' }}</span>
        </button>
      }
      <button
        class="noir-toggle deco-btn deco-btn--compact"
        type="button"
        (click)="themeToggle.emit()"
        [attr.aria-pressed]="isNoir()"
        [attr.title]="isNoir() ? copy().nav.switchToSepia : copy().nav.switchToNoir"
        [class.noir-active]="isNoir()"
        data-testid="noir-toggle"
      >
        <span class="view-mode-icon" aria-hidden="true">◐</span>
        <span class="view-mode-label" [attr.lang]="locale() === 'es' && isNoir() ? 'en' : null">{{
          isNoir() ? copy().nav.noirLabel : copy().nav.sepiaLabel
        }}</span>
        <span class="sr-only">
          — @if (isNoir()) {
            {{ copy().nav.switchToSepia }}
          } @else {
            {{ copy().nav.switchToNoirPrefix
            }}<span [attr.lang]="locale() === 'es' ? 'en' : null">{{ copy().nav.filmNoirTerm }}</span
            >{{ copy().nav.switchToNoirSuffix }}
          }
        </span>
      </button>
      <button
        class="view-mode-toggle deco-btn deco-btn--compact"
        type="button"
        (click)="viewModeToggle.emit()"
        [attr.aria-pressed]="isCinemaMode()"
        [attr.title]="isCinemaMode() ? copy().nav.switchToClassic : copy().nav.switchToCinema"
        [class.cinema-active]="isCinemaMode()"
      >
        <span class="view-mode-icon" aria-hidden="true">{{ isCinemaMode() ? '◈' : '≡' }}</span>
        <span class="view-mode-label">{{
          isCinemaMode() ? copy().nav.cinemaShortLabel : copy().nav.classicShortLabel
        }}</span>
        <span class="sr-only">
          — {{ isCinemaMode() ? copy().nav.switchToClassic : copy().nav.switchToCinema }}
        </span>
      </button>
    </div>
  `,
  styles: [
    `
      :host { display: contents; --gt: var(--color-gold-text); }
      .nav-view-mode { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: clamp(0.25rem, -0.2rem + 0.7vw, 0.4rem); flex: 0 1 auto; min-width: 0; }
      .nav-cv-link, .noir-toggle, .view-mode-toggle { overflow-wrap: anywhere; }
      .nav-cv-link { padding: 0.36rem clamp(0.45rem, -0.05rem + 0.75vw, 0.6rem); font-size: clamp(0.625rem, 0.45rem + 0.2vw, 0.66rem); letter-spacing: clamp(0.07em, -0.03rem + 0.12vw, 0.12em); }
      .effects-toggle, .noir-toggle, .view-mode-toggle { font-size: 0.7rem; }
      .effects-toggle { min-width: 30px; min-height: 30px; padding: 0.25rem 0.45rem; color: var(--gt); background: #9a7b2d1a; }
      .view-mode-toggle { display: none; }
      .noir-active, .cinema-active { background: #9a7b2d2e; color: var(--gt); }
      .view-mode-icon { font-size: 0.95rem; }

      @media (min-width: 1024px) {
        .view-mode-toggle { display: inline-flex; }
      }

      @media (max-width: 1023.98px) {
        .noir-toggle, .nav-cv-link { min-height: 44px; }
        .noir-toggle { min-width: 44px; padding: 0.5rem 0.85rem; }
        .nav-cv-link { padding: 0.5rem 0.75rem; }
      }

      @media (max-width: 640px) {
        .nav-cv-link { display: none; }
      }

      @media (min-width: 1024px) and (max-width: 1279.98px) {
        .noir-toggle, .view-mode-toggle { width: 30px; height: 30px; padding: 0; gap: 0; }
        .view-mode-label { display: none; }
      }
    `,
  ],
})
export class NavControlsComponent {
  readonly copy = inject(LocaleService).copy;
  readonly locale = input.required<Locale>();
  readonly showEffectsToggle = input(false);
  readonly effectsPaused = input(false);
  readonly isNoir = input(false);
  readonly isCinemaMode = input(false);

  readonly localeSelect = output<Locale>();
  readonly effectsToggle = output<void>();
  readonly themeToggle = output<void>();
  readonly viewModeToggle = output<void>();
}
