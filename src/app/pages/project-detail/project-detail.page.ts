import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { ApiService } from '../../core/api.service';
import { MediaUrlPipe } from '../../core/media-url';
import { LanguageService } from '../../core/language.service';
import { ProjectDetail } from '../../core/models';
import { StatusLabels } from '../../core/status-label';
import { DateLabels } from '../../core/date-label';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxButton } from '../../shared/nx-button/nx-button';

@Component({
  selector: 'app-project-detail',
  imports: [MediaUrlPipe, RouterLink, DecimalPipe, NxSection, NxEyebrow, NxButton],
  template: `
    @if (project(); as p) {
      <nx-section surface="dark" [tight]="true">
        <a class="back" routerLink="/projects">{{ t('project.all', 'All projects') }}</a>
        <nx-eyebrow [text]="p.city + ' · ' + statusLabels.project(p.status)" />
        <h1 class="type-display">{{ p.name }}</h1>
        <p class="type-body-lg muted-on-dark measure">{{ p.description }}</p>
        <dl class="facts">
          <div><dt>{{ t('project.city', 'City') }}</dt><dd>{{ p.city }}</dd></div>
          <div><dt>{{ t('project.district', 'District') }}</dt><dd>{{ p.district }}</dd></div>
          @if (p.developer) { <div><dt>{{ t('project.developer', 'Developer') }}</dt><dd>{{ p.developer }}</dd></div> }
          <div><dt>{{ t('project.completion', 'Completion') }}</dt><dd>{{ p.completionDate ? dateLabels.day(p.completionDate) : '—' }}</dd></div>
          <div><dt>{{ t('project.units', 'Units') }}</dt><dd>{{ units(p) }}</dd></div>
        </dl>
        @if (galleryImages().length || galleryVideos().length) {
          <div class="gallery" [attr.aria-label]="t('project.gallery', 'Project photographs')">
            @for (image of galleryImages(); track image.id) {
              <figure class="gallery__item">
                <img [src]="image.url | mediaUrl" [alt]="p.name + ' · ' + ($index + 1)" loading="lazy" width="1200" height="800" />
              </figure>
            }
            @for (video of galleryVideos(); track video.id) {
              <figure class="gallery__item gallery__item--video">
                <video [src]="video.url | mediaUrl" [attr.poster]="(video.posterUrl || galleryImages()[0]?.url || p.coverUrl) | mediaUrl" controls playsinline preload="metadata"></video>
              </figure>
            }
          </div>
        }
      </nx-section>

      <nx-section surface="light">
        <nx-eyebrow [text]="t('project.unitsEyebrow', 'UNITS')" [onLight]="true" />
        <h2 class="type-h1">{{ t('project.unitsTitle', 'Available in this project') }}</h2>
        <div class="grid">
          @for (unit of p.properties; track unit.id) {
            <a class="unit" [routerLink]="['/properties', unit.slug]">
              @if (unit.coverUrl) { <img [src]="unit.coverUrl | mediaUrl" [alt]="unit.title" loading="lazy" width="800" height="500" /> }
              <div class="unit__body">
                <h3 class="type-h3">{{ unit.title }}</h3>
                <p class="unit__meta">{{ unit.bedrooms }} {{ t('property.beds', 'Bedrooms') }} · {{ unit.areaSqm }} m²</p>
                <p class="unit__price">{{ unit.price | number: '1.0-0' }} {{ unit.currency }}</p>
              </div>
            </a>
          } @empty {
            <p class="muted-on-light">{{ t('project.noUnits', 'No units are published for this project yet.') }}</p>
          }
        </div>
        <a routerLink="/contact"><nx-button size="lg">{{ t('project.enquire', 'Ask about this project') }}</nx-button></a>
      </nx-section>
    } @else {
      <nx-section surface="dark">
        <p class="type-body-lg">{{ loading() ? t('common.loading', 'Loading') : t('project.notFound', 'That project could not be found.') }}</p>
        <a routerLink="/projects"><nx-button variant="outline">{{ t('project.all', 'All projects') }}</nx-button></a>
      </nx-section>
    }
  `,
  styleUrl: './project-detail.page.scss'
})
export class ProjectDetailPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly language = inject(LanguageService);
  readonly statusLabels = inject(StatusLabels);
  readonly dateLabels = inject(DateLabels);

  readonly project = signal<ProjectDetail | null>(null);
  readonly loading = signal(true);

  /** Everything the project has that is ready to show: the cover first, then the rest in the order saved. */
  readonly galleryImages = computed(() => {
    const media = this.project()?.media ?? [];
    return media
      .filter(item => item.kind === 'image' && !!item.url)
      .sort((a, b) => Number(b.isCover) - Number(a.isCover));
  });

  readonly galleryVideos = computed(() => (this.project()?.media ?? []).filter(item => item.kind === 'video' && !!item.url));

  async ngOnInit(): Promise<void> {
    const slug = this.route.snapshot.paramMap.get('slug');
    if (!slug) { this.loading.set(false); return; }
    try {
      this.project.set(await this.api.get<ProjectDetail>(`/api/projects/${slug}`, { lang: this.language.current() }).toPromise() ?? null);
    } finally {
      this.loading.set(false);
    }
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /**
   * How many units the project holds. The project's own read sends the units themselves and no count, so the row
   * counts the ones it was given; a count from the server wins the day it sends one. Counting here rather than
   * showing a number nobody sent is what stops the row reading "Units" with nothing after it.
   */
  units(project: ProjectDetail): number {
    return project.propertyCount ?? project.properties?.length ?? 0;
  }
}
