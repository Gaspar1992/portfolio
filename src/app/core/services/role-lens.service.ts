import { computed, Injectable, signal } from '@angular/core';
import type { Locale } from '../i18n/ui-copy';
import {
  DEFAULT_ROLE_FOCUS,
  normalizeRoleFocus,
  type RecruiterRoleFocus,
  ROLE_FOCUS_QUERY_PARAM,
} from '../utils/role-lens';

@Injectable({
  providedIn: 'root',
})
export class RoleLensService {
  private readonly initialQueryFocus = this.readQueryParamRoleFocus();

  readonly roleFocus = signal<RecruiterRoleFocus>(this.initialQueryFocus ?? DEFAULT_ROLE_FOCUS);
  readonly isExplicitFocus = signal<boolean>(this.initialQueryFocus !== null);
  readonly hasActiveLens = computed(
    () => this.roleFocus() !== DEFAULT_ROLE_FOCUS || this.isExplicitFocus()
  );

  setRoleFocus(roleFocus: RecruiterRoleFocus): void {
    const normalized = normalizeRoleFocus(roleFocus) ?? DEFAULT_ROLE_FOCUS;
    this.roleFocus.set(normalized);
    this.isExplicitFocus.set(true);
    this.syncUrlFocusParam(normalized);
  }

  applyFocusParam(url: URL): void {
    if (this.hasActiveLens()) {
      url.searchParams.set(ROLE_FOCUS_QUERY_PARAM, this.roleFocus());
      return;
    }

    if (
      url.searchParams.has(ROLE_FOCUS_QUERY_PARAM) &&
      !normalizeRoleFocus(url.searchParams.get(ROLE_FOCUS_QUERY_PARAM))
    ) {
      url.searchParams.delete(ROLE_FOCUS_QUERY_PARAM);
    }
  }

  buildShareableUrl(locale: Locale, hash?: string | null): string {
    if (typeof window === 'undefined' || !window.location?.href) {
      return '';
    }
    try {
      const url = new URL(window.location.href);
      if (locale === 'es') {
        url.searchParams.set('lang', 'es');
      } else if (url.searchParams.has('lang')) {
        url.searchParams.set('lang', 'en');
      }
      this.applyFocusParam(url);
      if (hash !== undefined) {
        const cleanHash = (hash ?? '').replace(/^#/, '').trim();
        url.hash = cleanHash;
      }
      return url.toString();
    } catch {
      return '';
    }
  }

  private readQueryParamRoleFocus(): RecruiterRoleFocus | null {
    if (typeof window === 'undefined' || !window.location?.search) {
      return null;
    }
    try {
      const params = new URLSearchParams(window.location.search);
      return normalizeRoleFocus(params.get(ROLE_FOCUS_QUERY_PARAM));
    } catch {
      return null;
    }
  }

  private syncUrlFocusParam(roleFocus: RecruiterRoleFocus): void {
    if (
      typeof window === 'undefined' ||
      !window.location?.href ||
      typeof window.history?.replaceState !== 'function'
    ) {
      return;
    }
    try {
      const url = new URL(window.location.href);
      if (roleFocus !== DEFAULT_ROLE_FOCUS) {
        if (url.searchParams.get(ROLE_FOCUS_QUERY_PARAM) === roleFocus) {
          return;
        }
        url.searchParams.set(ROLE_FOCUS_QUERY_PARAM, roleFocus);
        window.history.replaceState(window.history.state, '', url.toString());
        return;
      }

      if (
        url.searchParams.has(ROLE_FOCUS_QUERY_PARAM) &&
        url.searchParams.get(ROLE_FOCUS_QUERY_PARAM) !== DEFAULT_ROLE_FOCUS
      ) {
        url.searchParams.set(ROLE_FOCUS_QUERY_PARAM, DEFAULT_ROLE_FOCUS);
        window.history.replaceState(window.history.state, '', url.toString());
      }
    } catch {
      // Ignore history/URL restrictions in non-standard environments
    }
  }
}
