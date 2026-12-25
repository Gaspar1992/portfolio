import { inject, Pipe, type PipeTransform } from '@angular/core';
import { type Locale, UI_COPY } from '../i18n/ui-copy';
import { LocaleService } from '../services/locale.service';

function parseValidYear(dateStr: string | null | undefined): number | null {
  if (!dateStr || typeof dateStr !== 'string' || !dateStr.trim()) {
    return null;
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getUTCFullYear();
}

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
    const startYear = parseValidYear(startDate);
    if (startYear === null) {
      return '';
    }

    if (isCurrent || !endDate?.trim()) {
      const activeLocale = localeOverride ?? this.localeService?.locale() ?? 'en';
      return `${startYear} — ${UI_COPY[activeLocale].dateRange.present}`;
    }

    const endYear = parseValidYear(endDate);
    if (endYear === null) {
      return `${startYear}`;
    }

    return `${startYear} — ${endYear}`;
  }
}
