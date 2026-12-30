import type { Locale } from '../i18n/ui-copy';

export const PORTFOLIO_URL_EN = 'https://gaspar1992.github.io/portfolio/';
export const PORTFOLIO_URL_ES = 'https://gaspar1992.github.io/portfolio/?lang=es';

export function getPortfolioUrl(locale: Locale = 'en'): string {
  return locale === 'es' ? PORTFOLIO_URL_ES : PORTFOLIO_URL_EN;
}
