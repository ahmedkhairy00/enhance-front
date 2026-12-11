import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';
import { Section, SectionItem } from '../../core/models';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxButton } from '../../shared/nx-button/nx-button';

@Component({
  selector: 'app-offering',
  imports: [RouterLink, NxSection, NxEyebrow, NxButton],
  template: `
    @for (section of blocks(); track section.id) {
      @switch (section.kind) {
        @case ('hero') {
          <nx-section surface="dark">
            <nx-eyebrow [text]="section.eyebrow || ''" />
            <h1 class="type-display-xl">{{ section.title }}</h1>
            <p class="type-body-lg muted-on-dark lead">{{ section.subtitle }}</p>
            @if (section.actionLabel) {
              <a [routerLink]="section.actionUrl || '/properties'"><nx-button size="lg">{{ section.actionLabel }}</nx-button></a>
            }
          </nx-section>
        }
        @case ('richtext') {
          <nx-section surface="light">
            <div class="block">
              <nx-eyebrow [text]="section.eyebrow || ''" [onLight]="true" />
              <h2 class="type-h1">{{ section.title }}</h2>
              <p class="type-body-lg muted-on-light">{{ section.body }}</p>
            </div>
          </nx-section>
        }
        @case ('offering') {
          <nx-section surface="raised">
            <h2 class="type-h1">{{ section.title }}</h2>
            <div class="items">
              @for (item of section.items; track item.id) {
                <article>
                  <span class="items__index">{{ item.value }}</span>
                  <h3 class="type-h3">{{ item.title }}</h3>
                  <p class="muted-on-dark">{{ item.body }}</p>
                </article>
              }
            </div>
          </nx-section>
        }
        @case ('stats') {
          <nx-section surface="light" [tight]="true">
            <nx-eyebrow [text]="section.eyebrow || ''" [onLight]="true" />
            <h2 class="type-h2">{{ section.title }}</h2>
            <dl class="stack">
              @for (item of section.items; track item.id) {
                <div><dt>{{ item.label }}</dt><dd>{{ item.value }}</dd></div>
              }
            </dl>
          </nx-section>
        }
        @case ('cta') {
          <nx-section surface="dark" [tight]="true">
            <div class="cta">
              <div>
                <h2 class="type-h1">{{ section.title }}</h2>
                <p class="type-body-lg muted-on-dark">{{ section.subtitle }}</p>
              </div>
              @if (section.actionLabel) {
                <a [routerLink]="section.actionUrl || '/contact'"><nx-button size="lg">{{ section.actionLabel }}</nx-button></a>
              }
            </div>
          </nx-section>
        }
      }
    }
  `,
  styleUrl: './offering.page.scss'
})
export class OfferingPage implements OnInit {
  private readonly content = inject(ContentService);
  private readonly language = inject(LanguageService);
  private readonly sections = computed<Section[]>(() => this.content.page('offering')?.sections ?? []);

  /**
   * What the page shows. A workspace with its own sections renders them; one that has never been written, or
   * whose API is not answering, gets the composed page below. A public route is never a bare header and footer.
   */
  readonly blocks = computed<Section[]>(() => {
    const own = this.sections();
    return own.length ? own : this.defaultSections();
  });

  private defaultSections(): Section[] {
    const item = (index: number, title: string, body: string): SectionItem => ({
      id: `offering-default-${index}`, title, body, value: String(index).padStart(2, '0'),
      label: null, icon: null, imageUrl: null, url: null
    });

    return [
      {
        id: 'offering-default-hero', key: 'offering-hero', kind: 'hero',
        eyebrow: this.t('nav.offering', 'What we offer'),
        title: this.t('home.offering.title', 'One place for the property, the media and the client'),
        subtitle: this.t('home.offering.subtitle', 'The same catalogue runs the public site and the back office. Nothing is typed twice, and nothing is fixed in the page.'),
        body: null, imageUrl: null,
        actionLabel: this.t('home.hero.cta', 'Browse properties'), actionUrl: '/properties',
        items: []
      },
      {
        id: 'offering-default-body', key: 'offering-body', kind: 'offering',
        eyebrow: this.t('home.offering.eyebrow', 'What we offer'),
        title: this.t('home.offering.title', 'One place for the property, the media and the client'),
        subtitle: null, body: null, imageUrl: null, actionLabel: null, actionUrl: null,
        items: [
          item(1, this.t('home.offering.item1.title', 'Property catalogue'), this.t('home.offering.item1.body', 'Properties, projects, features and media with real relations, not a flat table.')),
          item(2, this.t('home.offering.item2.title', 'Media pipeline'), this.t('home.offering.item2.body', 'Every upload is converted to modern formats at five widths with a low-quality placeholder.')),
          item(3, this.t('home.offering.item3.title', 'Client pipeline'), this.t('home.offering.item3.body', 'Enquiries land in the inbox with the property attached, and an advisor is assigned.')),
          item(4, this.t('home.offering.item4.title', 'Five languages'), this.t('home.offering.item4.body', 'Content is translated in the database, not in the template.'))
        ]
      },
      {
        id: 'offering-default-cta', key: 'offering-cta', kind: 'cta',
        eyebrow: null,
        title: this.t('home.hero.title', 'Homes worth the move'),
        subtitle: this.t('home.hero.subtitle', 'A curated catalogue of homes, with verified pricing, honest photography and an advisor who answers.'),
        body: null, imageUrl: null,
        actionLabel: this.t('nav.contact', 'Contact'), actionUrl: '/contact',
        items: []
      }
    ];
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  async ngOnInit(): Promise<void> {
    if (!this.content.site()) await this.content.load();
  }
}
