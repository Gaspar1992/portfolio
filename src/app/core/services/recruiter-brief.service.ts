import { Injectable, inject } from '@angular/core';
import type { Locale } from '../i18n/ui-copy';
import type { LinkedInProfile } from '../schemas/profile.schema';
import { buildRecruiterBrief } from '../utils/recruiter-brief';
import type { ContactInquiryContext } from './contact-context.service';
import { LocaleService } from './locale.service';

@Injectable({
  providedIn: 'root',
})
export class RecruiterBriefService {
  private readonly localeService = inject(LocaleService);

  buildBrief(
    profile: LinkedInProfile | null | undefined,
    locale?: Locale,
    inquiryContext?: ContactInquiryContext | null
  ): string {
    return buildRecruiterBrief(profile, locale ?? this.localeService.locale(), inquiryContext);
  }

  async copyBrief(
    profile: LinkedInProfile | null | undefined,
    locale?: Locale,
    inquiryContext?: ContactInquiryContext | null
  ): Promise<boolean> {
    const brief = this.buildBrief(profile, locale, inquiryContext);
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
