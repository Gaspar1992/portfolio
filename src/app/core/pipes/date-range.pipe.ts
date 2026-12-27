import { inject, Pipe, type PipeTransform } from '@angular/core';
import { type Locale, UI_COPY } from '../i18n/ui-copy';
import { LocaleService } from '../services/locale.service';
import { parseValidUtcYear } from '../utils/profile-formatting.mjs';

@Pipe({
  name: 'dateRange',
  pure: false,
})
export class DateRangePipe implements PipeTransform {
  private readonly localeService = (() => {
    try {
      return inject(LocaleService, { optional: true });
    } catch {
      return null;
    }
  })();

  transform(
    startDate: string | null | undefined,
    endDate: string | null | undefined,
    isCurrent = false,
    localeOverride?: Locale
  ): string {
    const startYear = parseValidUtcYear(startDate);
    if (startYear === null) {
      return '';
    }

    if (isCurrent || !endDate?.trim()) {
      const activeLocale = localeOverride ?? this.localeService?.locale() ?? 'en';
      return `${startYear} — ${UI_COPY[activeLocale].dateRange.present}`;
    }

    const endYear = parseValidUtcYear(endDate);
    if (endYear === null) {
      return `${startYear}`;
    }

    return `${startYear} — ${endYear}`;
  }
}
