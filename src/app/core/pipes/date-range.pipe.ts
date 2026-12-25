import { Pipe, type PipeTransform } from '@angular/core';
import { parseValidUtcYear } from '../utils/profile-formatting.mjs';

@Pipe({
  name: 'dateRange',
})
export class DateRangePipe implements PipeTransform {
  transform(
    startDate: string | null | undefined,
    endDate: string | null | undefined,
    isCurrent = false
  ): string {
    const startYear = parseValidUtcYear(startDate);
    if (startYear === null) {
      return '';
    }

    if (isCurrent || !endDate?.trim()) {
      return `${startYear} — Present`;
    }

    const endYear = parseValidUtcYear(endDate);
    if (endYear === null) {
      return `${startYear}`;
    }

    return `${startYear} — ${endYear}`;
  }
}
