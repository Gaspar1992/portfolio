import { Injectable, inject } from '@angular/core';
import type { Locale } from '../i18n/ui-copy';
import {
  buildRecruiterBrief,
  buildRecruiterBriefPreview,
  type ProfileSummarySource,
  type RecruiterBriefPreview,
  type RecruiterRoleFocus,
} from '../utils/recruiter-brief';
import type { ContactInquiryContext } from './contact-context.service';
import { LocaleService } from './locale.service';

@Injectable({
  providedIn: 'root',
})
export class RecruiterBriefService {
  private readonly localeService = inject(LocaleService);

  buildPreview(
    profile: ProfileSummarySource | null | undefined,
    locale?: Locale,
    inquiryContext?: ContactInquiryContext | null,
    roleFocus?: RecruiterRoleFocus
  ): RecruiterBriefPreview {
    return buildRecruiterBriefPreview(
      profile,
      locale ?? this.localeService.locale(),
      inquiryContext,
      roleFocus
    );
  }

  buildBrief(
    profile: ProfileSummarySource | null | undefined,
    locale?: Locale,
    inquiryContext?: ContactInquiryContext | null,
    roleFocus?: RecruiterRoleFocus
  ): string {
    return buildRecruiterBrief(
      profile,
      locale ?? this.localeService.locale(),
      inquiryContext,
      roleFocus
    );
  }

  async copyText(text: string): Promise<boolean> {
    if (!text.trim()) {
      return false;
    }

    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    }

    return false;
  }

  async copyBrief(
    profile: ProfileSummarySource | null | undefined,
    locale?: Locale,
    inquiryContext?: ContactInquiryContext | null,
    roleFocus?: RecruiterRoleFocus
  ): Promise<boolean> {
    const brief = this.buildBrief(profile, locale, inquiryContext, roleFocus);
    return this.copyText(brief);
  }
}
