import { Injectable, inject } from '@angular/core';
import type { Locale } from '../i18n/ui-copy';
import type { LinkedInProfile } from '../schemas/profile.schema';
import { buildRecruiterBrief } from '../utils/recruiter-brief';
import { LocaleService } from './locale.service';

@Injectable({
  providedIn: 'root',
})
export class RecruiterBriefService {
  private readonly localeService = inject(LocaleService);

  buildBrief(profile: LinkedInProfile | null | undefined, locale?: Locale): string {
    return buildRecruiterBrief(profile, locale ?? this.localeService.locale());
  }

  async copyBrief(profile: LinkedInProfile | null | undefined, locale?: Locale): Promise<boolean> {
    const brief = this.buildBrief(profile, locale);
    if (!brief) {
      return false;
    }

    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      try {
        await navigator.clipboard.writeText(brief);
        return true;
      } catch {
        return false;
      }
    }

    return false;
  }
}
