import { Pipe, type PipeTransform } from '@angular/core';

function parseValidYear(dateStr: string | null | undefined): number | null {
  if (!dateStr || typeof dateStr !== 'string' || !dateStr.trim()) {
    return null;
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getUTCFullYear();
}

@Pipe({
  name: 'dateRange',
})
export class DateRangePipe implements PipeTransform {
  transform(
    startDate: string | null | undefined,
    endDate: string | null | undefined,
    isCurrent = false
  ): string {
    const startYear = parseValidYear(startDate);
    if (startYear === null) {
      return '';
    }

    if (isCurrent || !endDate?.trim()) {
      return `${startYear} — Present`;
    }

    const endYear = parseValidYear(endDate);
    if (endYear === null) {
      return `${startYear}`;
    }

    return `${startYear} — ${endYear}`;
  }
}
