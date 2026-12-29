import type { LinkedInProfile, UiCopy } from '@core';

export type PortfolioProject = LinkedInProfile['projects'][number];
export type ProjectPlatformHost = 'github' | 'youtube' | null;

const GITHUB_HOSTS = new Set(['github.com', 'www.github.com']);
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);

export function getProjectPlatformHost(url: string | null | undefined): ProjectPlatformHost {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (GITHUB_HOSTS.has(hostname)) return 'github';
    if (YOUTUBE_HOSTS.has(hostname)) return 'youtube';
    return null;
  } catch {
    return null;
  }
}

export function getProjectCtaLabel(
  project: PortfolioProject,
  projectsCopy: UiCopy['projects']
): string {
  if (project.ctaLabel) return project.ctaLabel;
  const host = getProjectPlatformHost(project.url);
  if (host === 'github') return projectsCopy.exploreGithub;
  if (host === 'youtube') return projectsCopy.watchYoutube;
  return projectsCopy.viewProject;
}

export function getProjectSrContext(project: PortfolioProject): string {
  return `: ${project.name}`;
}
