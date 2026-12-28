import { inject, Pipe, type PipeTransform } from '@angular/core';
import type { Locale } from '../i18n/ui-copy';
import { LocaleService } from '../services/locale.service';
import { parseValidUtcYear } from '../utils/profile-formatting.mjs';

const PRESENT_FALLBACK: Record<Locale, string> = {
  en: 'Present',
  es: 'Actualidad',
};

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
      const presentLabel = localeOverride
        ? PRESENT_FALLBACK[localeOverride]
        : (this.localeService?.copy().dateRange.present ?? PRESENT_FALLBACK.en);
      return `${startYear} — ${presentLabel}`;
    }

    const endYear = parseValidUtcYear(endDate);
    if (endYear === null) {
      return `${startYear}`;
    }

    return `${startYear} — ${endYear}`;
  }
}
