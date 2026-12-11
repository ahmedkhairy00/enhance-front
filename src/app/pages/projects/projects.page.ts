import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { MediaUrlPipe } from '../../core/media-url';
import { LanguageService } from '../../core/language.service';
import { StatusLabels } from '../../core/status-label';
import { ContentService } from '../../core/content.service';
import { ProjectSummary } from '../../core/models';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';

@Component({
  selector: 'app-projects',
  imports: [MediaUrlPipe, RouterLink, NxSection, NxEyebrow],
  template: `
    <nx-section surface="dark" [tight]="true">
      <nx-eyebrow [text]="t('projects.eyebrow', 'DEVELOPMENTS')" />
      <h1 class="type-display">{{ t('projects.title', 'Projects') }}</h1>
      <p class="type-body-lg muted-on-dark">{{ t('projects.subtitle', 'Developments we represent, with availability and completion dates.') }}</p>
    </nx-section>
    <nx-section surface="light">
      <div class="grid">
        @for (project of projects(); track project.id) {
          <a class="card" [routerLink]="['/projects', project.slug]">
            @if (project.coverUrl) { <img [src]="project.coverUrl | mediaUrl" [alt]="project.name" loading="lazy" width="800" height="500" /> }
            <div class="card__body">
              <p class="card__meta">{{ project.city }} · {{ statusLabels.project(project.status) }} · {{ plural('common.properties', project.propertyCount, '{n} properties') }}</p>
              <h2 class="type-h2">{{ project.name }}</h2>
              <p class="muted-on-light">{{ project.description }}</p>
            </div>
          </a>
        }
      </div>
    </nx-section>
  `,
  styleUrl: './projects.page.scss'
})
export class ProjectsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);
  readonly statusLabels = inject(StatusLabels);
  private readonly content = inject(ContentService);
  readonly projects = signal<ProjectSummary[]>([]);

  async ngOnInit(): Promise<void> {
    if (!this.content.site()) await this.content.load();
    this.projects.set((await this.api.get<ProjectSummary[]>('/api/projects', { lang: this.language.current() }).toPromise()) ?? []);
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }
  plural(key: string, count: number, fallback: string): string { return this.language.plural(key, count, fallback); }
}
