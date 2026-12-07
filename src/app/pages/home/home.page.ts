import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';
import { ApiService } from '../../core/api.service';
import { PropertySummary, ProjectSummary, Section, SectionItem } from '../../core/models';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxPropertyCard } from '../../shared/nx-property-card/nx-property-card';
import { LeadForm } from '../../shared/lead-form/lead-form';
import { NxVisible } from '../../shared/nx-visible/nx-visible.directive';
import { PermissionsService } from '../../core/permissions.service';

@Component({
  selector: 'app-home',
  imports: [RouterLink, DecimalPipe, NxSection, NxEyebrow, NxButton, NxPropertyCard, LeadForm, NxVisible],
  template: `
    @if (content.loading()) {
      <div class="container loading">{{ t('common.loading', 'Loading content') }}…</div>
    } @else if (content.error()) {
      <div class="container loading" role="alert">{{ content.error() }}</div>
    } @else {
      @for (section of sections(); track section.id) {
        @switch (section.kind) {
          @case ('hero') {
            <nx-section surface="dark" [anchor]="section.key">
              <div class="hero">
                <div class="hero__copy">
                  <nx-eyebrow [text]="section.eyebrow || ''" />
                  <h1 class="type-display-xl">{{ section.title }}</h1>
                  <p class="type-body-lg hero__subtitle">{{ section.subtitle }}</p>
                  <div class="hero__actions">
                    @if (section.actionLabel) {
                      <a [routerLink]="section.actionUrl || '/properties'"><nx-button size="lg">{{ section.actionLabel }}</nx-button></a>
                    }
                    <a routerLink="/offering"><nx-button variant="outline" size="lg">{{ t('home.whatWeOffer', 'What we offer') }}</nx-button></a>
                  </div>
                </div>
                <ul class="hero__points">
                  @for (item of section.items; track item.id) {
                    <li>
                      <span class="hero__index">{{ item.value }}</span>
                      <div>
                        <p class="hero__point-title">{{ item.title }}</p>
                        <p class="hero__point-body">{{ item.body }}</p>
                      </div>
                    </li>
                  }
                </ul>
              </div>
            </nx-section>
          }
          @case ('featuredproperties') {
            <nx-section surface="light" [anchor]="section.key">
              <div class="section-head">
                <div>
                  <nx-eyebrow [text]="section.eyebrow || ''" [onLight]="true" />
                  <h2 class="type-h1">{{ section.title }}</h2>
                  <p class="type-body-lg muted-on-light section-head__sub">{{ section.subtitle }}</p>
                </div>
                @if (section.actionLabel) {
                  <a class="section-head__link" [routerLink]="section.actionUrl || '/properties'">{{ section.actionLabel }}</a>
                }
              </div>
              <div class="grid grid--3">
                @for (property of featured(); track property.id) {
                  <nx-property-card [property]="property" />
                }
              </div>
            </nx-section>
          }
          @case ('projects') {
            <nx-section surface="dark" [anchor]="section.key">
              <div class="section-head">
                <div>
                  <nx-eyebrow [text]="section.eyebrow || ''" />
                  <h2 class="type-h1">{{ section.title }}</h2>
                  <p class="type-body-lg muted-on-dark section-head__sub">{{ section.subtitle }}</p>
                </div>
                @if (section.actionLabel) {
                  <a class="section-head__link section-head__link--light" [routerLink]="section.actionUrl || '/projects'">{{ section.actionLabel }}</a>
                }
              </div>
              <div class="grid grid--3">
                @for (project of projects(); track project.id) {
                  <a class="project" [routerLink]="['/projects', project.slug]">
                    @if (project.coverUrl) { <img [src]="project.coverUrl" [alt]="project.name" loading="lazy" width="800" height="500" /> }
                    <div class="project__body">
                      <p class="project__meta">{{ project.city }} · {{ project.propertyCount }} {{ t('common.properties', 'properties') }}</p>
                      <h3 class="type-h3">{{ project.name }}</h3>
                      <p class="project__desc">{{ project.description }}</p>
                    </div>
                  </a>
                }
              </div>
            </nx-section>
          }
          @case ('offering') {
            <nx-section surface="light" [anchor]="section.key">
              <div class="offering">
                <div>
                  <nx-eyebrow [text]="section.eyebrow || ''" [onLight]="true" />
                  <h2 class="type-h1">{{ section.title }}</h2>
                  <p class="type-body-lg muted-on-light">{{ section.subtitle }}</p>
                  @if (section.actionLabel) {
                    <a class="section-head__link" [routerLink]="section.actionUrl || '/offering'">{{ section.actionLabel }}</a>
                  }
                </div>
                <ul class="offering__items">
                  @for (item of section.items; track item.id) {
                    <li>
                      <span class="offering__index">{{ item.value }}</span>
                      <h3 class="type-h3">{{ item.title }}</h3>
                      <p class="muted-on-light">{{ item.body }}</p>
                    </li>
                  }
                </ul>
              </div>
            </nx-section>
          }
          @case ('stats') {
            <nx-section surface="raised" [anchor]="section.key" [tight]="true">
              <h2 class="type-h2 stats__title">{{ section.title }}</h2>
              <dl class="stats">
                @for (item of section.items; track item.id) {
                  <div class="stats__item">
                    <dt class="stats__value">{{ item.value }}</dt>
                    <dd class="stats__label">{{ item.label }}</dd>
                  </div>
                }
              </dl>
            </nx-section>
          }
          @case ('testimonials') {
            <nx-section *nxVisible="'site.testimonials'" surface="dark" [anchor]="section.key">
              <nx-eyebrow [text]="section.eyebrow || ''" />
              <h2 class="type-h1">{{ section.title }}</h2>
              <div class="grid grid--3 testimonials">
                @for (item of section.items; track item.id) {
                  <blockquote>
                    <p class="testimonials__quote">“{{ item.body }}”</p>
                    <footer class="testimonials__who">{{ item.title }}<span>{{ item.label }}</span></footer>
                  </blockquote>
                }
              </div>
            </nx-section>
          }
          @case ('cta') {
            <nx-section surface="light" [anchor]="section.key" [tight]="true">
              <div class="cta">
                <div>
                  <h2 class="type-h1">{{ section.title }}</h2>
                  <p class="type-body-lg muted-on-light">{{ section.subtitle }}</p>
                </div>
                @if (section.actionLabel) {
                  <a [routerLink]="section.actionUrl || '/contact'"><nx-button size="lg">{{ section.actionLabel }}</nx-button></a>
                }
              </div>
            </nx-section>
          }
          @case ('contact') {
            <nx-section surface="dark" [anchor]="section.key">
              <div class="contact">
                <div>
                  <nx-eyebrow [text]="section.eyebrow || ''" />
                  <h2 class="type-h1">{{ section.title }}</h2>
                  <p class="type-body-lg muted-on-dark">{{ section.subtitle }}</p>
                  <dl class="contact__details">
                    <div><dt>{{ t('contact.email', 'Email') }}</dt><dd>{{ content.settings('contact.email') }}</dd></div>
                    <div><dt>{{ t('contact.phone', 'Phone') }}</dt><dd>{{ content.settings('contact.phone') }}</dd></div>
                    <div><dt>{{ t('contact.address', 'Address') }}</dt><dd>{{ content.settings('contact.address') }}</dd></div>
                    <div><dt>{{ t('contact.hours', 'Hours') }}</dt><dd>{{ content.settings('contact.hours') }}</dd></div>
                  </dl>
                </div>
                <app-lead-form />
              </div>
            </nx-section>
          }
          @default {
            <nx-section surface="dark" [anchor]="section.key" [tight]="true">
              <nx-eyebrow [text]="section.eyebrow || ''" />
              <h2 class="type-h2">{{ section.title }}</h2>
              @if (section.body) { <p class="type-body-lg muted-on-dark">{{ section.body }}</p> }
            </nx-section>
          }
        }
      }
    }
  `,
  styleUrl: './home.page.scss'
})
export class HomePage implements OnInit {
  readonly content = inject(ContentService);
  private readonly language = inject(LanguageService);
  private readonly permissions = inject(PermissionsService);
  private readonly api = inject(ApiService);

  private readonly featuredList = signal<PropertySummary[]>([]);
  private readonly projectList = signal<ProjectSummary[]>([]);
  readonly featured = computed(() => this.featuredList());
  readonly projects = computed(() => this.projectList());

  readonly sections = computed<Section[]>(() => this.content.page('home')?.sections ?? []);

  async ngOnInit(): Promise<void> {
    if (!this.content.site()) await this.content.load();
    await this.permissions.load();
    const [properties, projects] = await Promise.all([
      this.api.get<{ items: PropertySummary[] }>('/api/properties', { pageSize: 6, featured: true, lang: this.language.current() }).toPromise(),
      this.api.get<ProjectSummary[]>('/api/projects', { featured: true, lang: this.language.current() }).toPromise()
    ]);
    this.featuredList.set(properties?.items ?? []);
    this.projectList.set(projects ?? []);
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }
}
