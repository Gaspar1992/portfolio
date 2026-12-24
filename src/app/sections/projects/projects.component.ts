import { Component, computed, inject } from '@angular/core';
import { DateRangePipe, type LinkedInProfile, ProfileService } from '@core';

type Project = LinkedInProfile['projects'][number];

@Component({
  selector: 'app-projects',
  imports: [DateRangePipe],
  template: `
    <section 
      class="section-transition projects-section" 
      id="projects"
      aria-labelledby="projects-title"
      role="region"
      data-testid="projects-section">
      <div class="container">
        <h2 class="text-center" id="projects-title">Featured Productions</h2>
        
        <div class="divider-deco mb-6" aria-hidden="true">
          <div class="divider-icon">
            <span aria-hidden="true">❖</span>
          </div>
        </div>
        
        @if (sortedProjects().length === 0) {
          <p class="text-center" role="status" data-testid="projects-empty">No projects available at this time.</p>
        } @else {
          <ul class="grid grid-2 projects-list" role="list" aria-label="Featured projects" data-testid="projects-grid">
            @for (project of sortedProjects(); track project.id; let i = $index) {
              <li class="projects-list-item">
                <article class="card-deco project-card" [attr.aria-labelledby]="'project-' + project.id" data-testid="project-card">
                  <div class="project-playbill" aria-hidden="true">
                    <span class="playbill-number">PROD. {{ formatProdNumber(i + 1) }}</span>
                    <span class="playbill-platform">{{ getProjectPlatform(project) }}</span>
                  </div>
                  <header class="project-header">
                    <h3 [id]="'project-' + project.id" data-testid="project-name">{{ project.name }}</h3>
                    <span class="project-type" data-testid="project-date">{{ project.startDate | dateRange: project.endDate : false }}</span>
                  </header>
                  <p data-testid="project-description">{{ project.description }}</p>
                  @if (project.url) {
                    <div class="project-links" data-testid="project-links">
                      <a [href]="project.url" 
                         target="_blank" 
                         rel="noopener noreferrer"
                         class="btn-deco"
                         [attr.aria-label]="getProjectAriaLabel(project)"
                         data-testid="project-link">
                        <span>View Project</span>
                      </a>
                    </div>
                  }
                  <ul class="project-tags" role="list" aria-label="Project technologies">
                    @for (tech of project.technologies.slice(0, 4) || []; track tech) {
                      <li class="tag-deco">{{ tech }}</li>
                    }
                  </ul>
                </article>
              </li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  styles: [
    `
    .projects-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .projects-list-item {
      display: flex;
    }

    .projects-list-item > .project-card {
      width: 100%;
    }

    .project-card {
      display: flex;
      flex-direction: column;
    }

    .project-playbill {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-block-end: 0.6rem;
      margin-block-end: 0.9rem;
      border-block-end: 1px solid color-mix(in srgb, var(--color-gold), transparent 55%);
      font-family: var(--font-display);
      font-size: 0.68rem;
      letter-spacing: 0.2em;
      text-transform: uppercase;
    }

    .playbill-number {
      color: var(--color-gold-text);
      font-weight: 700;
    }

    .playbill-platform {
      color: var(--color-bronze);
      border: 1px solid color-mix(in srgb, var(--color-gold), transparent 55%);
      padding: 0.1rem 0.45rem;
      font-size: 0.62rem;
    }

    .project-header {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      margin-block-end: 1rem;
      gap: 0.5rem;
    }

    .project-type {
      font-family: var(--font-display);
      font-size: 0.7rem;
      letter-spacing: 0.15em;
      text-transform: uppercase;
      padding: 0.2rem 0.6rem;
      background: var(--color-black);
      color: var(--color-on-dark);
    }

    .project-links { margin-block: 1.25rem; }
    .project-tags {
      list-style: none;
      margin: 0;
      margin-block-start: auto;
      padding: 0;
      padding-block-start: 1rem;
    }
    
  `,
  ],
})
export class ProjectsComponent {
  profile = inject(ProfileService).profile;

  readonly sortedProjects = computed<Project[]>(() => {
    const projects = this.profile()?.projects ?? [];
    return [...projects].sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''));
  });

  formatProdNumber(index: number): string {
    return index.toString().padStart(2, '0');
  }

  getProjectPlatform(project: Project): string {
    const url = project.url ?? '';
    if (url.includes('github.com')) return 'GITHUB';
    if (url.includes('youtube.com') || url.includes('youtu.be')) return 'YOUTUBE';
    return 'ARCHIVE';
  }

  getProjectAriaLabel(project: Project): string {
    const url = project.url ?? '';
    if (url.includes('github.com')) {
      return `View project ${project.name} on GitHub`;
    }
    if (url.includes('youtube.com') || url.includes('youtu.be')) {
      return `Watch project ${project.name} on YouTube`;
    }
    return `View project ${project.name} in a new tab`;
  }
}
