import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';
import { ApiService } from '../../core/api.service';
import { PagedResult, PropertySummary, ProjectSummary, Section, SectionItem } from '../../core/models';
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
      @for (block of blocks(); track block.id) {
        @switch (block.kind) {
          @case ('hero') {
            <nx-section surface="dark" [anchor]="block.key">
              <div class="hero">
                <div class="hero__copy">
                  <nx-eyebrow [text]="block.eyebrow || ''" />
                  <h1 class="type-display-xl hero__title">{{ block.title }}</h1>
                  @if (block.subtitle) {
                    <p class="type-body-lg hero__subtitle">{{ block.subtitle }}</p>
                  }
                  <div class="hero__actions">
                    @if (block.actionLabel) {
                      <a [routerLink]="block.actionUrl || '/properties'"><nx-button size="lg">{{ block.actionLabel }}</nx-button></a>
                    }
                    <a routerLink="/offering"><nx-button variant="outline" size="lg">{{ t('home.whatWeOffer', 'What we offer') }}</nx-button></a>
                  </div>
                </div>

                <aside class="hero__aside">
                  @if (heroProperty(); as home) {
                    <a class="feature" [routerLink]="['/properties', home.slug]">
                      @if (home.coverUrl) {
                        <img class="feature__img" [src]="home.coverUrl" [alt]="home.title" width="900" height="1120" />
                      } @else {
                        <span class="feature__blank" aria-hidden="true"></span>
                      }
                      <span class="feature__body">
                        <span class="type-caption feature__label">{{ t('home.featuredLabel', 'Featured home') }}</span>
                        <span class="feature__title">{{ home.title }}</span>
                        <span class="feature__meta">
                          {{ home.bedrooms }} {{ t('property.beds', 'beds') }} · {{ home.city }} ·
                          {{ home.price | number: '1.0-0' }} {{ home.currency }}
                        </span>
                      </span>
                    </a>
                  } @else {
                    <div class="hero__mark" aria-hidden="true">
                      <span class="hero__mark-word">{{ brand() }}</span>
                    </div>
                  }

                  @if (showCounts()) {
                  <dl class="counts">
                    <div>
                      <dt class="type-caption">{{ t('home.count.properties', 'Properties') }}</dt>
                      <dd>{{ totals().properties }}</dd>
                    </div>
                    <div>
                      <dt class="type-caption">{{ t('home.count.projects', 'Projects') }}</dt>
                      <dd>{{ totals().projects }}</dd>
                    </div>
                    <div>
                      <dt class="type-caption">{{ t('home.count.languages', 'Languages') }}</dt>
                      <dd>{{ totals().languages }}</dd>
                    </div>
                  </dl>
                  }
                </aside>
              </div>

              @if (block.items.length) {
                <ul class="pillars">
                  @for (item of block.items; track item.id) {
                    <li>
                      <span class="type-caption pillars__index">{{ item.value }}</span>
                      <p class="pillars__title">{{ item.title }}</p>
                      <p class="pillars__body">{{ item.body }}</p>
                    </li>
                  }
                </ul>
              }
            </nx-section>
          }

          @case ('featuredproperties') {
            <nx-section surface="light" [anchor]="block.key">
              <header class="head">
                <div>
                  <nx-eyebrow [text]="block.eyebrow || ''" [onLight]="true" />
                  <h2 class="type-h1">{{ block.title }}</h2>
                  @if (block.subtitle) {
                    <p class="type-body-lg muted-on-light head__sub">{{ block.subtitle }}</p>
                  }
                </div>
                @if (block.actionLabel) {
                  <a class="head__link" [routerLink]="block.actionUrl || '/properties'">{{ block.actionLabel }}</a>
                }
              </header>

              @if (featured().length) {
                <div class="cards">
                  @for (property of featured(); track property.id) {
                    <nx-property-card [property]="property" />
                  }
                </div>
              } @else {
                <p class="muted-on-light empty">{{ t('home.empty.properties', 'New homes are being added. Tell us what you are looking for and we will call you when one matches.') }}</p>
              }
            </nx-section>
          }

          @case ('projects') {
            <nx-section surface="dark" [anchor]="block.key">
              <header class="head">
                <div>
                  <nx-eyebrow [text]="block.eyebrow || ''" />
                  <h2 class="type-h1">{{ block.title }}</h2>
                  @if (block.subtitle) {
                    <p class="type-body-lg muted-on-dark head__sub">{{ block.subtitle }}</p>
                  }
                </div>
                @if (block.actionLabel) {
                  <a class="head__link head__link--light" [routerLink]="block.actionUrl || '/projects'">{{ block.actionLabel }}</a>
                }
              </header>

              @if (projects().length) {
                <div class="projects">
                  @for (project of projects(); track project.id; let i = $index) {
                    <a class="project" [class.project--flip]="i % 2 === 1" [routerLink]="['/projects', project.slug]">
                      <span class="project__media">
                        @if (project.coverUrl) {
                          <img [src]="project.coverUrl" [alt]="project.name" loading="lazy" width="1000" height="750" />
                        }
                      </span>
                      <span class="project__body">
                        <span class="type-caption project__meta">
                          {{ project.city }} · {{ project.propertyCount }} {{ t('common.properties', 'properties') }}
                        </span>
                        <span class="type-h2 project__name">{{ project.name }}</span>
                        @if (project.description) {
                          <span class="muted-on-dark project__desc">{{ project.description }}</span>
                        }
                        <span class="project__more">{{ t('common.view', 'View project') }}</span>
                      </span>
                    </a>
                  }
                </div>
              } @else {
                <p class="muted-on-dark empty">{{ t('home.empty.projects', 'Developments we represent will appear here as they launch.') }}</p>
              }
            </nx-section>
          }

          @case ('stats') {
            <nx-section surface="raised" [anchor]="block.key" [tight]="true">
              <div class="stats">
                @if (block.title) {
                  <h2 class="type-h2 stats__title">{{ block.title }}</h2>
                }
                <dl class="stats__grid">
                  @for (item of block.items; track item.id) {
                    <div class="stats__item">
                      <dt class="stats__value">{{ item.value }}</dt>
                      <dd class="type-caption stats__label">{{ item.label }}</dd>
                    </div>
                  }
                </dl>
              </div>
            </nx-section>
          }

          @case ('offering') {
            <nx-section surface="light" [anchor]="block.key">
              <div class="offering">
                <div class="offering__intro">
                  <nx-eyebrow [text]="block.eyebrow || ''" [onLight]="true" />
                  <h2 class="type-h1">{{ block.title }}</h2>
                  @if (block.subtitle) {
                    <p class="type-body-lg muted-on-light">{{ block.subtitle }}</p>
                  }
                  @if (block.actionLabel) {
                    <a class="head__link" [routerLink]="block.actionUrl || '/offering'">{{ block.actionLabel }}</a>
                  }
                </div>
                <ul class="offering__items">
                  @for (item of block.items; track item.id) {
                    <li>
                      <span class="type-caption offering__index">{{ item.value }}</span>
                      <h3 class="type-h3">{{ item.title }}</h3>
                      <p class="muted-on-light">{{ item.body }}</p>
                    </li>
                  }
                </ul>
              </div>
            </nx-section>
          }

          @case ('testimonials') {
            <nx-section *nxVisible="'site.testimonials'" surface="dark" [anchor]="block.key">
              <header class="head">
                <div>
                  <nx-eyebrow [text]="block.eyebrow || ''" />
                  <h2 class="type-h1">{{ block.title }}</h2>
                </div>
              </header>
              <div class="quotes">
                @for (item of block.items; track item.id) {
                  <blockquote>
                    <p class="quotes__text">{{ item.body }}</p>
                    <footer class="quotes__who">{{ item.title }}<span>{{ item.label }}</span></footer>
                  </blockquote>
                }
              </div>
            </nx-section>
          }

          @case ('cta') {
            <nx-section surface="light" [anchor]="block.key" [tight]="true">
              <div class="cta">
                <div>
                  <h2 class="type-h1">{{ block.title }}</h2>
                  @if (block.subtitle) {
                    <p class="type-body-lg muted-on-light">{{ block.subtitle }}</p>
                  }
                </div>
                @if (block.actionLabel) {
                  <a [routerLink]="block.actionUrl || '/contact'"><nx-button size="lg">{{ block.actionLabel }}</nx-button></a>
                }
              </div>
            </nx-section>
          }

          @case ('contact') {
            <nx-section surface="dark" [anchor]="block.key">
              <div class="contact">
                <div class="contact__intro">
                  <nx-eyebrow [text]="block.eyebrow || ''" />
                  <h2 class="type-h1">{{ block.title }}</h2>
                  @if (block.subtitle) {
                    <p class="type-body-lg muted-on-dark">{{ block.subtitle }}</p>
                  }
                  @if (contactDetails().length) {
                    <dl class="contact__details">
                      @for (row of contactDetails(); track row.label) {
                        <div>
                          <dt class="type-caption">{{ row.label }}</dt>
                          <dd>{{ row.value }}</dd>
                        </div>
                      }
                    </dl>
                  }
                </div>
                <div class="contact__form"><app-lead-form /></div>
              </div>
            </nx-section>
          }

          @default {
            <nx-section surface="dark" [anchor]="block.key" [tight]="true">
              <div class="prose">
                <nx-eyebrow [text]="block.eyebrow || ''" />
                <h2 class="type-h2">{{ block.title }}</h2>
                @if (block.body) {
                  <p class="type-body-lg muted-on-dark">{{ block.body }}</p>
                }
              </div>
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
  private readonly propertyTotal = signal(0);

  readonly featured = computed(() => this.featuredList());
  readonly projects = computed(() => this.projectList());
  /** The first featured home becomes the hero's photograph; without one the hero falls back to the brand mark. */
  readonly heroProperty = computed(() => this.featuredList()[0] ?? null);
  readonly brand = computed(() => this.content.settings('brand.name', 'Enhance'));

  /** Nothing counted yet means no counters: three zeroes read as a broken page, not as a new workspace. */
  readonly showCounts = computed(() =>
    this.propertyTotal() > 0 || this.projectList().length > 0 || this.language.languages().length > 0);

  /** A row with no value is a label pointing at nothing, so only the details that exist are shown. */
  readonly contactDetails = computed(() => [
    { label: this.t('contact.email', 'Email'), value: this.content.settings('contact.email') },
    { label: this.t('contact.phone', 'Phone'), value: this.content.settings('contact.phone') },
    { label: this.t('contact.address', 'Address'), value: this.content.settings('contact.address') },
    { label: this.t('contact.hours', 'Hours'), value: this.content.settings('contact.hours') }
  ].filter(row => row.value));

  readonly totals = computed(() => ({
    properties: this.propertyTotal().toLocaleString('en-US'),
    projects: String(this.projectList().length),
    languages: String(this.language.languages().length)
  }));

  private readonly sections = computed<Section[]>(() => this.content.page('home')?.sections ?? []);

  /**
   * What the home page shows. A workspace with content renders its own sections in their own order; a
   * brand-new one has none, and an empty page is not a landing page, so it gets a composed one built from
   * the brand settings, the catalogue and the interface strings. Nothing here is a claim about the
   * business: the numbers come from the catalogue itself.
   */
  readonly blocks = computed<Section[]>(() => {
    const fromContent = this.sections();
    return fromContent.length ? fromContent : this.defaultBlocks();
  });

  async ngOnInit(): Promise<void> {
    if (!this.content.site()) await this.content.load();
    await this.permissions.load();
    const [properties, projects] = await Promise.all([
      this.api.get<PagedResult<PropertySummary>>('/api/properties', { pageSize: 6, featured: true, lang: this.language.current() }).toPromise(),
      this.api.get<ProjectSummary[]>('/api/projects', { featured: true, lang: this.language.current() }).toPromise()
    ]);
    this.featuredList.set(properties?.items ?? []);
    this.propertyTotal.set(properties?.total ?? properties?.items?.length ?? 0);
    this.projectList.set(projects ?? []);
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  private defaultBlocks(): Section[] {
    const item = (index: number, title: string, body: string): SectionItem => ({
      id: `default-${index}`, title, body, value: String(index).padStart(2, '0'),
      label: null, icon: null, imageUrl: null, url: null
    });
    const counts = this.totals();

    return [
      {
        id: 'default-hero', key: 'home-hero', kind: 'hero',
        eyebrow: this.t('home.hero.eyebrow', 'Luxury real estate'),
        title: this.content.settings('brand.tagline') || this.t('home.hero.title', 'Homes worth the move'),
        subtitle: this.t('home.hero.subtitle', 'A curated catalogue of homes, with verified pricing, honest photography and an advisor who answers.'),
        body: null, imageUrl: null,
        actionLabel: this.t('home.hero.cta', 'Browse properties'), actionUrl: '/properties',
        items: [
          item(1, this.t('home.hero.point1.title', 'Verified listings'), this.t('home.hero.point1.body', 'Every home is inspected before it is published.')),
          item(2, this.t('home.hero.point2.title', 'Direct advisors'), this.t('home.hero.point2.body', 'You talk to the advisor who knows the building.')),
          item(3, this.t('home.hero.point3.title', 'Clear pricing'), this.t('home.hero.point3.body', 'Price, fees and payment plan stated up front.'))
        ]
      },
      {
        id: 'default-featured', key: 'home-featured', kind: 'featuredproperties',
        eyebrow: this.t('home.featured.eyebrow', 'Selected homes'),
        title: this.t('home.featured.title', 'Featured properties'),
        subtitle: this.t('home.featured.subtitle', 'Hand-picked from the catalogue this week.'),
        body: null, imageUrl: null,
        actionLabel: this.t('home.featured.cta', 'View all properties'), actionUrl: '/properties',
        items: []
      },
      {
        id: 'default-projects', key: 'home-projects', kind: 'projects',
        eyebrow: this.t('home.projects.eyebrow', 'Developments'),
        title: this.t('home.projects.title', 'Landmark projects'),
        subtitle: this.t('home.projects.subtitle', 'New developments we represent, with availability and completion dates.'),
        body: null, imageUrl: null,
        actionLabel: this.t('home.projects.cta', 'See all projects'), actionUrl: '/projects',
        items: []
      },
      ...(this.showCounts() ? [{
        id: 'default-stats', key: 'home-stats', kind: 'stats',
        eyebrow: null,
        title: this.t('home.stats.title', 'The catalogue right now'),
        subtitle: null, body: null, imageUrl: null, actionLabel: null, actionUrl: null,
        items: [
          { id: 'default-stat-1', value: counts.properties, label: this.t('home.count.properties', 'Properties'), title: null, body: null, icon: null, imageUrl: null, url: null },
          { id: 'default-stat-2', value: counts.projects, label: this.t('home.count.projects', 'Projects'), title: null, body: null, icon: null, imageUrl: null, url: null },
          { id: 'default-stat-3', value: counts.languages, label: this.t('home.count.languages', 'Languages'), title: null, body: null, icon: null, imageUrl: null, url: null }
        ]
      } as Section] : []),
      {
        id: 'default-offering', key: 'home-offering', kind: 'offering',
        eyebrow: this.t('home.offering.eyebrow', 'What we offer'),
        title: this.t('home.offering.title', 'One place for the property, the media and the client'),
        subtitle: this.t('home.offering.subtitle', 'The same catalogue runs the public site and the back office. Nothing is typed twice, and nothing is fixed in the page.'),
        body: null, imageUrl: null,
        actionLabel: this.t('home.offering.cta', 'How it works'), actionUrl: '/offering',
        items: [
          item(1, this.t('home.offering.item1.title', 'Property catalogue'), this.t('home.offering.item1.body', 'Properties, projects, features and media with real relations, not a flat table.')),
          item(2, this.t('home.offering.item2.title', 'Media pipeline'), this.t('home.offering.item2.body', 'Every upload is converted to modern formats at five widths with a low-quality placeholder.')),
          item(3, this.t('home.offering.item3.title', 'Client pipeline'), this.t('home.offering.item3.body', 'Enquiries land in the inbox with the property attached, and an advisor is assigned.')),
          item(4, this.t('home.offering.item4.title', 'Five languages'), this.t('home.offering.item4.body', 'Content is translated in the database, not in the template.'))
        ]
      },
      {
        id: 'default-contact', key: 'home-contact', kind: 'contact',
        eyebrow: this.t('home.contact.eyebrow', 'Contact'),
        title: this.t('home.contact.title', 'Talk to an advisor'),
        subtitle: this.t('home.contact.subtitle', 'Tell us what you are looking for and we will come back with a short list.'),
        body: null, imageUrl: null, actionLabel: null, actionUrl: null,
        items: []
      }
    ];
  }
}
