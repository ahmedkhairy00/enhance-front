import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';
import { ApiService } from '../../core/api.service';
import { PagedResult, PropertySummary } from '../../core/models';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxPropertyCard } from '../../shared/nx-property-card/nx-property-card';

@Component({
  selector: 'app-properties',
  imports: [FormsModule, NxSection, NxEyebrow, NxField, NxButton, NxPropertyCard],
  template: `
    <nx-section surface="dark" [tight]="true">
      <nx-eyebrow [text]="t('properties.eyebrow', 'CATALOGUE')" />
      <h1 class="type-display">{{ t('properties.title', 'Properties') }}</h1>
      <p class="type-body-lg muted-on-dark">{{ t('properties.subtitle', 'Every listing with verified pricing and media.') }}</p>

      <form class="filters" (ngSubmit)="search()">
        <nx-field id="q" [label]="t('properties.search', 'Search')" [(value)]="query" />
        <label class="filters__select">
          <span>{{ t('properties.type', 'Type') }}</span>
          <select [(ngModel)]="type" name="type">
            <option value="">{{ t('properties.any', 'Any') }}</option>
            @for (option of types; track option) { <option [value]="option">{{ option }}</option> }
          </select>
        </label>
        <label class="filters__select">
          <span>{{ t('properties.beds', 'Bedrooms') }}</span>
          <select [(ngModel)]="beds" name="beds">
            <option value="">{{ t('properties.any', 'Any') }}</option>
            @for (option of [1,2,3,4,5]; track option) { <option [value]="option">{{ option }}+</option> }
          </select>
        </label>
        <nx-button type="submit">{{ t('properties.apply', 'Apply') }}</nx-button>
      </form>
    </nx-section>

    <nx-section surface="light">
      <p class="results">{{ total() }} {{ t('properties.found', 'properties found') }}</p>
      @if (loading()) {
        <p class="muted-on-light">{{ t('common.loading', 'Loading') }}…</p>
      } @else if (!items().length) {
        <p class="muted-on-light">{{ t('properties.empty', 'No properties match those filters.') }}</p>
      } @else {
        <div class="grid">
          @for (property of items(); track property.id) { <nx-property-card [property]="property" /> }
        </div>
        <div class="pager">
          <nx-button variant="outline" [disabled]="page() === 1" (pressed)="go(page() - 1)">{{ t('common.previous', 'Previous') }}</nx-button>
          <span class="pager__label">{{ page() }} / {{ totalPages() || 1 }}</span>
          <nx-button variant="outline" [disabled]="page() >= totalPages()" (pressed)="go(page() + 1)">{{ t('common.next', 'Next') }}</nx-button>
        </div>
      }
    </nx-section>
  `,
  styleUrl: './properties.page.scss'
})
export class PropertiesPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);
  readonly content = inject(ContentService);

  readonly types = ['Apartment', 'Villa', 'Penthouse', 'Townhouse', 'Duplex', 'Office', 'Chalet'];
  readonly items = signal<PropertySummary[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = signal(0);
  readonly loading = signal(true);

  query = '';
  type = '';
  beds = '';

  async ngOnInit(): Promise<void> {
    if (!this.content.site()) await this.content.load();
    await this.search();
  }

  async search(): Promise<void> {
    this.page.set(1);
    await this.load();
  }

  async go(page: number): Promise<void> {
    this.page.set(page);
    await this.load();
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    const result = await this.api.get<PagedResult<PropertySummary>>('/api/properties', {
      q: this.query, type: this.type.toLowerCase(), beds: this.beds || null,
      page: this.page(), pageSize: 9, lang: this.language.current()
    }).toPromise();
    this.items.set(result?.items ?? []);
    this.total.set(result?.total ?? 0);
    this.totalPages.set(result?.totalPages ?? 0);
    this.loading.set(false);
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }
}
