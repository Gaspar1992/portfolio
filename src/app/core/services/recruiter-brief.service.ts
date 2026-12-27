import { Injectable } from '@angular/core';
import type { LinkedInProfile } from '../schemas/profile.schema';
import { buildRecruiterBrief } from '../utils/recruiter-brief';

@Injectable({
  providedIn: 'root',
})
export class RecruiterBriefService {
  buildBrief(profile: LinkedInProfile | null | undefined): string {
    return buildRecruiterBrief(profile);
  }

  async copyBrief(profile: LinkedInProfile | null | undefined): Promise<boolean> {
    const brief = this.buildBrief(profile);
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
