import type { Locale } from '../i18n/ui-copy';

export const CV_PATH_EN = 'cv-gaspar-rodriguez.pdf';
export const CV_PATH_ES = 'cv-gaspar-rodriguez-es.pdf';

export function getCvPathForLocale(locale: Locale = 'en'): string {
  return locale === 'es' ? CV_PATH_ES : CV_PATH_EN;
}
