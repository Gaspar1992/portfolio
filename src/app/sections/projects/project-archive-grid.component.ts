import { Component, computed, inject, input, output, signal } from '@angular/core';
import { LocaleService, PrintLifecycleService, resolveProjectSlug, ViewModeService } from '@core';
import { DateRangePipe } from '@core/pipes/date-range.pipe';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import {
  formatSkillDisplayLabel,
  normalizeSkillName,
  resolveSkillEvidenceKeys,
} from '@core/utils/profile-curation.mjs';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';
import {
  getProjectCtaLabel,
  getProjectSrContext,
  type PortfolioProject,
} from './project-link-helpers';

export type ArchiveEmblemType = 'chip' | 'octahedron' | 'arcade';
export type ArchiveSkillTargetResolver = (project: PortfolioProject, tech: string) => string | null;

export interface ArchiveMediaLink {
  url: string;
  label: string;
}

@Component({
  selector: 'app-project-archive-grid',
  imports: [DateRangePipe, SectionCopyLinkComponent],
  template: `
    <ul class="archive-grid" role="list" [attr.aria-label]="copy().projects.archiveGridAriaLabel">
      @for (project of projects(); track project.id) {
        @let mediaLinks = getArchiveMediaLinks(project);
        @let dossierOpen = isDossierExpanded(project.id);
        <li class="archive-list-item">
          <article
            class="archive-item"
            [id]="'project-item-' + project.id"
            [class.is-highlighted]="isHighlighted(project.id)"
            [attr.tabindex]="isHighlighted(project.id) ? -1 : null"
            [attr.aria-labelledby]="'project-' + project.id"
            data-testid="archive-project-card">
            <div class="archive-item-top">
              @if (!project.preview) {
                <svg
                  aria-hidden="true"
                  class="archive-emblem"
                  fill="none"
                  height="40"
                  viewBox="0 0 44 44"
                  width="40"
                  data-testid="archive-project-emblem">
                  @switch (getArchiveEmblemType(project)) {
                    @case ('chip') {
                      <rect x="11" y="11" width="22" height="22" class="emblem-accent" stroke-width="1.2" />
                      <rect x="15" y="15" width="14" height="14" class="emblem-ink" stroke-width="1" />
                      <path d="M18 20H26L18 24H26" class="emblem-accent" stroke-width="1.1" />
                      <path
                        d="M15 5V11M22 5V11M29 5V11M15 33V39M22 33V39M29 33V39M5 15H11M5 22H11M5 29H11M33 15H39M33 22H39M33 29H39"
                        class="emblem-ink"
                        stroke-width="1" />
                    }
                    @case ('octahedron') {
                      <polygon points="22,5 37,22 22,39 7,22" class="emblem-accent" stroke-width="1.2" />
                      <polygon points="22,5 28,22 22,39 16,22" class="emblem-ink" stroke-width="1" />
                      <line x1="7" y1="22" x2="37" y2="22" class="emblem-ink" stroke-width="1" />
                      <circle cx="22" cy="22" r="2" class="emblem-accent-fill" />
                    }
                    @default {
                      <polygon points="22,6 38,22 22,38 6,22" class="emblem-accent" stroke-width="1.2" />
                      <rect x="17" y="17" width="10" height="10" class="emblem-ink" stroke-width="1" />
                      <rect x="20" y="11" width="4" height="4" class="emblem-accent" stroke-width="1" />
                      <rect x="20" y="29" width="4" height="4" class="emblem-accent" stroke-width="1" />
                      <rect x="11" y="20" width="4" height="4" class="emblem-accent" stroke-width="1" />
                      <rect x="29" y="20" width="4" height="4" class="emblem-accent" stroke-width="1" />
                    }
                  }
                </svg>
              } @else if (project.startDate) {
                <span class="archive-date" data-testid="archive-project-date">
                  {{ project.startDate | dateRange: project.endDate : false }}
                </span>
              }
              @if (project.badge) {
                <span class="archive-era-badge" data-testid="archive-project-badge">{{ project.badge }}</span>
              }
            </div>

            <header class="archive-item-header">
              <h3 [id]="'project-' + project.id" class="archive-item-title" data-testid="project-name">{{ project.name }}</h3>
              <app-section-copy-link
                [sectionId]="'projects/' + getProjectSlug(project)"
                [sectionLabel]="project.name"
                buttonTestId="archive-project-copy-link" />
              @if (!project.preview && project.startDate) {
                <span class="archive-date" data-testid="archive-project-date">
                  {{ project.startDate | dateRange: project.endDate : false }}
                </span>
              }
            </header>

            @if (project.preview) {
              <div class="archive-preview-frame">
                <img
                  class="archive-preview"
                  [src]="getPreviewSrc(project.preview)"
                  [alt]="project.preview.alt"
                  [attr.width]="project.preview.width"
                  [attr.height]="project.preview.height"
                  loading="lazy"
                  decoding="async"
                  data-testid="archive-project-preview" />
              </div>
            }

            @if (project.description) {
              <p class="archive-description" data-testid="archive-project-description">{{ project.description }}</p>
            }

            @if (project.narrative?.impact) {
              <blockquote class="archive-takeaway" data-testid="archive-project-takeaway">
                {{ project.narrative?.impact }}
              </blockquote>
            }

            @if (hasFilmNotes(project)) {
              <div class="archive-dossier">
                <button
                  type="button"
                  class="archive-dossier-toggle"
                  [attr.aria-expanded]="dossierOpen"
                  [attr.aria-controls]="'archive-dossier-' + project.id"
                  [attr.aria-label]="getDossierAriaLabel(project, dossierOpen)"
                  (click)="toggleDossier(project.id)"
                  data-testid="archive-dossier-toggle">
                  <span>{{ copy().projects.vaultFilmNotesLabel }} <span aria-hidden="true">{{ dossierOpen ? '▴' : '▾' }}</span></span>
                  <span class="archive-dossier-state" [class.is-open]="dossierOpen" aria-hidden="true">{{ dossierOpen ? copy().projects.vaultFilmNotesOpen : copy().projects.vaultFilmNotesCollapsed }}</span>
                </button>
                @if (dossierOpen) {
                  <div
                    class="archive-dossier-panel"
                    [id]="'archive-dossier-' + project.id"
                    data-testid="archive-dossier-panel">
                    @if (project.narrative?.challenge) {
                      <p><strong class="archive-dossier-label">{{ copy().projects.challengeLabel }}</strong> {{ project.narrative?.challenge }}</p>
                    }
                    @if (project.narrative?.architecture) {
                      <p class="archive-dossier-arch"><strong class="archive-dossier-label">{{ copy().projects.architectureLabel }}</strong> {{ project.narrative?.architecture }}</p>
                    }
                  </div>
                }
              </div>
            }

            @if (project.technologies.length > 0) {
              <ul
                class="archive-tags"
                role="list"
                [attr.aria-label]="copy().projects.archivedTechAriaLabel"
                data-testid="archive-project-tags">
                @for (tech of project.technologies; track tech) {
                  @if (!isPrinting() && resolveSkillTarget(project, tech); as targetSkill) {
                    <li class="archive-tag-item">
                      <button
                        type="button"
                        class="archive-tag archive-tag-btn"
                        [class.is-skill-match]="isMatchingTechnology(project.id, tech)"
                        [attr.aria-label]="getTechAriaLabel(tech, targetSkill)"
                        (click)="skillSelected.emit(targetSkill)"
                        data-testid="archive-skill-tag">
                        <span>{{ formatSkillLabel(tech) }}</span>
                        <span class="tag-arrow" aria-hidden="true">→</span>
                      </button>
                    </li>
                  } @else {
                    <li
                      class="archive-tag"
                      [class.is-skill-match]="isMatchingTechnology(project.id, tech)"
                      data-testid="archive-static-tag">{{ formatSkillLabel(tech) }}</li>
                  }
                }
              </ul>
            }

            <div class="archive-footer">
              @if (mediaLinks.length > 0) {
                <div class="archive-links">
                  @for (link of mediaLinks; track link.url) {
                    <a
                      [href]="link.url"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="archive-link"
                      data-testid="project-link">
                      {{ link.label }} <span aria-hidden="true">↗</span><span class="sr-only">{{ getProjectSrContext(project) }}</span>
                    </a>
                  }
                </div>
              } @else {
                <span class="archive-badge" data-testid="project-archive-badge">{{ getProjectArchiveLabel(project) }}</span>
              }
            </div>
          </article>
        </li>
      }
    </ul>
  `,
  styles: [
    `
    :host { display: block; --g: var(--color-gold); --gb: var(--border-control-gold); --gl: color-mix(in srgb, var(--g), transparent 60%); --c: var(--color-cream-light); --p: var(--ink-primary); --s: var(--ink-secondary); }
    .archive-list-item, .archive-item { min-width: 0; }
    .archive-grid, .archive-tags { list-style: none; margin: 0; padding: 0; }
    .archive-date, .archive-era-badge, .archive-tag, .archive-link, .archive-badge, .archive-dossier-toggle, .archive-dossier-label { font-family: var(--font-display); text-transform: uppercase; }
    .archive-date, .archive-link, .archive-dossier-label, .is-open { color: var(--color-gold-text); }
    .archive-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1.15rem; }
    .archive-item { display: flex; flex-direction: column; gap: 0.7rem; height: 100%; }
    .is-highlighted { outline: 2px solid var(--g); outline-offset: 4px; background: color-mix(in srgb, var(--g), transparent 88%); }
    .archive-list-item + .archive-list-item { border-left: 1px solid var(--gl); padding-left: 1.15rem; }
    .archive-item-top, .archive-dossier-toggle { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
    .archive-emblem { flex-shrink: 0; display: block; }
    .emblem-accent { stroke: var(--g); }
    .emblem-accent-fill { fill: var(--g); }
    .emblem-ink { stroke: var(--p); }
    .archive-era-badge, .archive-tag, .archive-preview-frame, .archive-dossier-toggle { border: 1px solid var(--gb); background: var(--c); }
    .archive-era-badge, .archive-tag { font-size: 0.58rem; font-weight: 600; }
    .archive-era-badge { color: var(--s); padding: 0.2rem 0.55rem; line-height: 1.3; letter-spacing: 0.14em; }
    .archive-item-header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.35rem 0.65rem; padding-bottom: 0.5rem; border-bottom: 1px solid var(--gl); }
    .archive-item-title { margin-bottom: 0; font-size: 0.85rem; letter-spacing: 0.12em; line-height: 1.35; }
    .archive-date { font-size: 0.62rem; font-weight: 600; letter-spacing: 0.12em; white-space: nowrap; }
    .archive-preview-frame { padding: 0.35rem; }
    .archive-preview { display: block; width: 100%; height: auto; }
    .archive-description, .archive-dossier-panel p { margin: 0; font-size: 0.8rem; line-height: 1.5; color: var(--s); }
    .archive-takeaway { margin: 0; padding-left: 0.7rem; border-left: 2px solid var(--g); font-size: 0.8rem; font-style: italic; line-height: 1.5; color: var(--p); }
    .archive-dossier-toggle, .archive-tag-btn { appearance: none; cursor: pointer; }
    .archive-dossier-toggle { width: 100%; padding: 0.45rem 0.65rem; font-size: 0.62rem; font-weight: 600; letter-spacing: 0.12em; color: var(--p); &:hover, &:focus-visible { border-color: var(--g); } }
    .archive-dossier-state { font-size: 0.56rem; color: var(--s); }
    .archive-dossier-panel { margin-top: 0.3rem; padding: 0.85rem; border: 1px solid var(--g); outline: 1px solid var(--gb); outline-offset: -4px; background: var(--c); }
    .archive-dossier-label { display: block; margin-bottom: 0.15rem; font-size: 0.58rem; letter-spacing: 0.12em; }
    .archive-dossier-arch { margin-top: 0.6rem; padding-top: 0.6rem; border-top: 1px solid var(--gl); }
    .archive-tags, .archive-links { display: flex; flex-wrap: wrap; }
    .archive-tags { gap: 0.35rem; }
    .archive-tag { color: var(--p); padding: 0.2rem 0.45rem; letter-spacing: 0.1em; }
    .archive-tag-btn { display: inline-flex; align-items: center; gap: 0.28rem; transition: 0.2s; &:hover, &:focus-visible, &.is-skill-match { background: var(--accent-gold-fill); color: var(--ink-on-accent); border-color: var(--g); } }
    .archive-footer { margin-top: auto; padding-top: 0.65rem; border-top: 1px solid var(--gl); }
    .archive-links { align-items: center; gap: 0.5rem 1.1rem; }
    .archive-link { font-size: 0.64rem; font-weight: 600; letter-spacing: 0.14em; padding-bottom: 0.1rem; border-bottom: 1px solid var(--border-control-gold); white-space: nowrap; &:hover, &:focus-visible { border-bottom-color: var(--g); } }
    .archive-badge { font-size: 0.62rem; letter-spacing: 0.11em; color: var(--color-text-muted); }
    @container section-container (max-width: 640px) {
      .archive-grid { grid-template-columns: 1fr; gap: 0.9rem; }
      .archive-list-item + .archive-list-item { border-left: 0; padding-left: 0; border-top: 1px solid var(--gl); padding-top: 0.9rem; }
    }
  `,
  ],
})
export class ProjectArchiveGridComponent {
  private readonly highlightService = inject(SectionHighlightService);
  private readonly localeService = inject(LocaleService);
  private readonly printLifecycle = inject(PrintLifecycleService);
  private readonly viewModeService = inject(ViewModeService);
  readonly copy = this.localeService.copy;

  readonly projects = input.required<ReadonlyArray<PortfolioProject>>();
  readonly highlightedProjectId = input<string | null>(null);
  readonly isPrintingInput = input<boolean | null>(null, { alias: 'isPrinting' });
  readonly isPrinting = computed(() => this.isPrintingInput() ?? this.printLifecycle.isPrinting());
  readonly skillTargetResolver = input<ArchiveSkillTargetResolver | null>(null);
  readonly skillSelected = output<string>();

  readonly expandedDossiers = signal<ReadonlySet<string>>(new Set());

  isHighlighted(projectId: string): boolean {
    return (
      this.highlightService.highlightedProjectIds().has(projectId) ||
      this.highlightedProjectId() === projectId
    );
  }

  hasFilmNotes(project: PortfolioProject): boolean {
    return Boolean(project.narrative?.challenge || project.narrative?.architecture);
  }

  isDossierExpanded(projectId: string): boolean {
    return this.isPrinting() || this.expandedDossiers().has(projectId);
  }

  toggleDossier(projectId: string): void {
    this.expandedDossiers.update((current) => {
      const next = new Set(current);
      if (next.has(projectId)) {
        next.delete(projectId);
      } else {
        next.add(projectId);
      }
      return next;
    });
  }

  getDossierAriaLabel(project: PortfolioProject, isOpen: boolean): string {
    const t = this.copy().projects;
    const suffix = isOpen ? t.vaultFilmNotesCloseAriaSuffix : t.vaultFilmNotesOpenAriaSuffix;
    return `${t.vaultFilmNotesLabel}${suffix}${project.name}`;
  }

  getPreviewSrc(preview: NonNullable<PortfolioProject['preview']>): string {
    return !this.isPrinting() && this.viewModeService.isNoir()
      ? (preview.srcNoir ?? preview.src)
      : preview.src;
  }

  resolveSkillTarget(project: PortfolioProject, tech: string): string | null {
    const resolver = this.skillTargetResolver();
    return resolver ? resolver(project, tech) : null;
  }

  isMatchingTechnology(projectId: string, tech: string): boolean {
    const activeSkill = this.highlightService.activeSkillName();
    if (!activeSkill || !this.isHighlighted(projectId)) return false;
    return resolveSkillEvidenceKeys(tech).includes(normalizeSkillName(activeSkill));
  }

  getTechAriaLabel(tech: string, targetSkill: string): string {
    const t = this.copy().projects;
    const techLabel = this.formatSkillLabel(tech);
    const targetLabel = this.formatSkillLabel(targetSkill);
    const label =
      normalizeSkillName(tech) === normalizeSkillName(targetSkill)
        ? techLabel
        : `${techLabel} (${targetLabel})`;
    return `${t.viewSkillEvidenceAriaPrefix}${label}${t.viewSkillEvidenceAriaSuffix}`;
  }

  getProjectSlug(project: PortfolioProject): string {
    return resolveProjectSlug(project);
  }

  formatSkillLabel(skillName: string): string {
    return formatSkillDisplayLabel(skillName, this.localeService.locale());
  }

  getProjectSrContext(project: PortfolioProject): string {
    return getProjectSrContext(project);
  }

  getProjectArchiveLabel(project: PortfolioProject): string {
    const base = project.ctaLabel || this.copy().projects.academicArchive;
    return project.associatedWith ? `${base} · ${project.associatedWith}` : base;
  }

  getArchiveEmblemType(project: PortfolioProject): ArchiveEmblemType {
    const fingerprint = `${project.id} ${project.badge ?? ''} ${project.name}`.toLowerCase();
    if (
      fingerprint.includes('z80') ||
      fingerprint.includes('amstrad') ||
      fingerprint.includes('tradams')
    ) {
      return 'chip';
    }
    if (fingerprint.includes('opengl') || fingerprint.includes('vesper')) {
      return 'octahedron';
    }
    return 'arcade';
  }

  getArchiveMediaLinks(project: PortfolioProject): ArchiveMediaLink[] {
    const rawCandidates = [project.url, ...(project.images ?? [])];
    const uniqueUrls: string[] = [];
    const seen = new Set<string>();

    for (const candidate of rawCandidates) {
      if (typeof candidate !== 'string') continue;
      const trimmed = candidate.trim();
      if (!trimmed) continue;
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      } catch {
        continue;
      }
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        uniqueUrls.push(trimmed);
      }
    }

    if (uniqueUrls.length === 0) return [];
    if (uniqueUrls.length === 1) {
      return [{ url: uniqueUrls[0], label: getProjectCtaLabel(project, this.copy().projects) }];
    }

    const prefix = this.copy().projects.watchDemoPrefix;
    return uniqueUrls.map((url, index) => ({
      url,
      label: `${prefix} ${index + 1}`,
    }));
  }
}
