import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { ProjectDetail } from '../../core/models';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxButton } from '../../shared/nx-button/nx-button';

@Component({
  selector: 'app-project-detail',
  imports: [RouterLink, DecimalPipe, NxSection, NxEyebrow, NxButton],
  template: `
    @if (project(); as p) {
      <nx-section surface="dark" [tight]="true">
        <a class="back" routerLink="/projects">{{ t('project.all', 'All projects') }}</a>
        <nx-eyebrow [text]="p.city + ' · ' + p.status" />
        <h1 class="type-display">{{ p.name }}</h1>
        <p class="type-body-lg muted-on-dark measure">{{ p.description }}</p>
        <dl class="facts">
          <div><dt>{{ t('project.city', 'City') }}</dt><dd>{{ p.city }}</dd></div>
          <div><dt>{{ t('project.district', 'District') }}</dt><dd>{{ p.district }}</dd></div>
          @if (p.developer) { <div><dt>{{ t('project.developer', 'Developer') }}</dt><dd>{{ p.developer }}</dd></div> }
          <div><dt>{{ t('project.completion', 'Completion') }}</dt><dd>{{ p.completionDate || '—' }}</dd></div>
          <div><dt>{{ t('project.units', 'Units') }}</dt><dd>{{ p.propertyCount }}</dd></div>
        </dl>
        @if (p.coverUrl) { <img class="cover" [src]="p.coverUrl" [alt]="p.name" width="1600" height="900" /> }
      </nx-section>

      <nx-section surface="light">
        <nx-eyebrow [text]="t('project.unitsEyebrow', 'UNITS')" [onLight]="true" />
        <h2 class="type-h1">{{ t('project.unitsTitle', 'Available in this project') }}</h2>
        <div class="grid">
          @for (unit of p.properties; track unit.id) {
            <a class="unit" [routerLink]="['/properties', unit.slug]">
              @if (unit.coverUrl) { <img [src]="unit.coverUrl" [alt]="unit.title" loading="lazy" width="800" height="500" /> }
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

  readonly project = signal<ProjectDetail | null>(null);
  readonly loading = signal(true);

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
}
