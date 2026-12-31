import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { type Locale, LocaleService } from '@core';

export type LocaleToggleVariant = 'nav' | 'drawer' | 'edition';

@Component({
  selector: 'app-locale-toggle-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- biome-ignore lint/a11y/useSemanticElements: Preserves segmented toggle layout while exposing an accessible group -->
    <div
      class="deco-segmented"
      [class.lang-switcher]="variant() !== 'edition'"
      [class.nav-lang-switcher]="variant() === 'nav'"
      [class.lang-switcher--drawer]="variant() === 'drawer'"
      [class.cv-edition-group]="variant() === 'edition'"
      role="group"
      [attr.aria-label]="groupAriaLabel()"
      [attr.data-testid]="groupTestId()"
    >
      <button
        type="button"
        class="deco-segmented-btn"
        [class.lang-btn]="variant() !== 'edition'"
        [class.cv-edition-btn]="variant() === 'edition'"
        [class.is-active]="selectedLocale() === 'en'"
        [attr.aria-pressed]="selectedLocale() === 'en'"
        [attr.title]="enTitle()"
        [attr.lang]="pageLocale() === 'es' ? 'en' : null"
        [attr.data-testid]="enTestId()"
        (click)="localeSelect.emit('en')"
      >
        EN<span class="sr-only"> — English</span>
      </button>
      @if (showSeparator()) {
        <span class="lang-sep" aria-hidden="true">|</span>
      }
      <button
        type="button"
        class="deco-segmented-btn"
        [class.lang-btn]="variant() !== 'edition'"
        [class.cv-edition-btn]="variant() === 'edition'"
        [class.is-active]="selectedLocale() === 'es'"
        [attr.aria-pressed]="selectedLocale() === 'es'"
        [attr.title]="esTitle()"
        [attr.lang]="pageLocale() === 'en' ? 'es' : null"
        [attr.data-testid]="esTestId()"
        (click)="localeSelect.emit('es')"
      >
        ES<span class="sr-only"> — Español</span>
      </button>
    </div>
  `,
  styles: [
    `
      :host {
        display: contents;
      }

      .lang-btn {
        padding: 0.36rem 0.48rem;
      }

      .lang-sep {
        color: #9a7b2d99;
        font-size: 0.6rem;
        user-select: none;
      }

      .cv-edition-group {
        flex-wrap: wrap;
      }

      .cv-edition-btn {
        min-width: 44px;
        min-height: 44px;
        padding: 0.45rem 0.75rem;
        border-left: 1px solid var(--border-control-gold);

        &:first-child {
          border-left: 0;
        }
      }

      @media (max-width: 1023.98px) {
        .nav-lang-switcher {
          min-height: 44px;
        }

        .nav-lang-switcher .lang-btn {
          min-width: 44px;
        }
      }

      @media (max-width: 640px) {
        .nav-lang-switcher {
          display: none;
        }

        .lang-switcher--drawer {
          width: 100%;
          justify-content: center;

          .lang-btn {
            flex: 1;
            min-height: 44px;
            font-size: 0.8rem;
          }
        }
      }
    `,
  ],
})
export class LocaleToggleGroupComponent {
  private readonly localeService = inject(LocaleService);

  readonly selectedLocale = input.required<Locale>();
  readonly groupAriaLabel = input.required<string>();
  readonly variant = input<LocaleToggleVariant>('edition');
  readonly showSeparator = input(false);
  readonly enTitle = input<string | null>(null);
  readonly esTitle = input<string | null>(null);
  readonly groupTestId = input<string | null>(null);
  readonly enTestId = input<string | null>(null);
  readonly esTestId = input<string | null>(null);

  readonly localeSelect = output<Locale>();

  readonly pageLocale = this.localeService.locale;
}
