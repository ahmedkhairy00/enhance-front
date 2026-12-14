import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';
import { ApiService } from '../../core/api.service';
import { PagedResult, PropertySummary, PROPERTY_TYPES } from '../../core/models';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxPropertyCard } from '../../shared/nx-property-card/nx-property-card';
import { QueryStream } from '../../core/query-stream';
import { findPriceBand, priceBands } from '../../core/price-bands';

@Component({
  selector: 'app-properties',
  imports: [FormsModule, NxSection, NxEyebrow, NxField, NxButton, NxPropertyCard],
  template: `
    <nx-section surface="dark" [tight]="true">
      <nx-eyebrow [text]="t('properties.eyebrow', 'CATALOGUE')" />
      <h1 class="type-display">{{ t('properties.title', 'Properties') }}</h1>
      <p class="type-body-lg muted-on-dark">{{ t('properties.subtitle', 'Every listing with verified pricing and media.') }}</p>

      <form class="filters" (ngSubmit)="search()">
        <nx-field id="q" [label]="t('properties.search', 'Search')" [(value)]="query" (valueChange)="onFilterChange()" />
        <label class="filters__select">
          <span>{{ t('properties.type', 'Type') }}</span>
          <select [(ngModel)]="type" name="type" (ngModelChange)="onFilterChange()">
            <option value="">{{ t('properties.any', 'Any') }}</option>
            @for (option of types; track option) { <option [value]="option">{{ option }}</option> }
          </select>
        </label>
        <label class="filters__select">
          <span>{{ t('properties.beds', 'Bedrooms') }}</span>
          <select [(ngModel)]="beds" name="beds" (ngModelChange)="onFilterChange()">
            <option value="">{{ t('properties.any', 'Any') }}</option>
            @for (option of [1,2,3,4,5]; track option) { <option [value]="option">{{ option }}+</option> }
          </select>
        </label>
        <label class="filters__select">
          <span>{{ t('properties.price', 'Price') }}</span>
          <select [(ngModel)]="price" name="price" (ngModelChange)="onFilterChange()">
            <option value="">{{ t('properties.any', 'Any') }}</option>
            @for (band of bands; track band.value) { <option [value]="band.value">{{ band.label }}</option> }
          </select>
        </label>
        <nx-button type="submit">{{ t('properties.apply', 'Apply') }}</nx-button>
      </form>
    </nx-section>

    <nx-section surface="light">
      <p class="results">{{ plural('properties.found', total(), '{n} properties found') }}</p>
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
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  readonly content = inject(ContentService);

  readonly types = PROPERTY_TYPES;
  readonly items = signal<PropertySummary[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = signal(0);
  readonly loading = signal(true);

  query = '';
  type = '';
  beds = '';
  price = '';

  /** The same bands the hero's search strip offers, so a search started there can be finished and widened here. */
  readonly bands = priceBands(this.language.current());
  /** The first read of the address bar always runs a request, even when it carries no filters at all. */
  private started = false;

  /** Every filter on this screen goes through one stream: a new pick cancels the request in flight. */
  private readonly results = new QueryStream<PropertyFilters, PagedResult<PropertySummary>>(
    filters => this.api.get<PagedResult<PropertySummary>>('/api/properties', {
      q: filters.q, type: filters.type, beds: filters.beds || null,
      minPrice: filters.minPrice, maxPrice: filters.maxPrice,
      page: filters.page, pageSize: 9, lang: filters.lang
    }),
    { debounceMs: 250 }
  );

  constructor() {
    this.results.stream$.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(result => {
      this.loading.set(result.status === 'loading');
      if (result.status !== 'loaded') {
        if (result.status === 'error') { this.items.set([]); this.total.set(0); this.totalPages.set(0); }
        return;
      }
      this.items.set(result.data?.items ?? []);
      this.total.set(result.data?.total ?? 0);
      this.totalPages.set(result.data?.totalPages ?? 0);
    });
  }

  async ngOnInit(): Promise<void> {
    if (!this.content.site()) await this.content.load();
    // The address bar is the filter. The hero's search strip and the home page's category chips arrive here with
    // their choices in the query string, and a filtered list is only worth sharing if it survives being copied out
    // of the browser. Reading it on entry and on every later change keeps a link honest in both directions.
    this.read(this.route.snapshot.queryParamMap);
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroy)).subscribe(params => this.read(params));
  }

  /** Applies the query string to the form, and runs a request only when it actually differs from what is already
   *  on screen, so the navigation that records a filter does not re-ask for the same page. */
  private read(params: ParamMap): void {
    const q = params.get('q') ?? '';
    // Back to the catalogue's own spelling of the type: a link may carry any case, but the select only knows its
    // own options, and a value it cannot match would leave the control blank while the list is filtered.
    const asked = params.get('type') ?? '';
    const type = this.types.find(option => option.toLowerCase() === asked.toLowerCase()) ?? '';
    const beds = params.get('beds') ?? '';
    const price = params.get('price') ?? '';
    const page = Math.max(1, Number(params.get('page') ?? 1) || 1);
    const changed = q !== this.query || type !== this.type || beds !== this.beds || price !== this.price
      || page !== this.page();
    this.query = q;
    this.type = type;
    this.beds = beds;
    this.price = price;
    this.page.set(page);
    if (changed || !this.started) {
      this.started = true;
      this.apply();
    }
  }

  /** Writes the filters to the address bar without stacking a history entry behind every keystroke. */
  private write(): void {
    const queryParams: Record<string, string | null> = {
      q: this.query.trim() || null,
      type: this.type || null,
      beds: this.beds || null,
      price: this.price || null,
      page: this.page() > 1 ? String(this.page()) : null
    };
    void this.router.navigate([], { relativeTo: this.route, queryParams, replaceUrl: true });
  }

  onFilterChange(): void {
    this.page.set(1);
    this.write();
    this.apply();
  }

  search(): void { this.onFilterChange(); }

  go(page: number): void {
    this.page.set(page);
    this.write();
    this.apply();
  }

  private apply(): void {
    const band = findPriceBand(this.bands, this.price || null);
    this.results.select({
      q: this.query.trim(),
      type: this.type.toLowerCase(),
      beds: this.beds,
      minPrice: band?.min ?? null,
      maxPrice: band?.max ?? null,
      page: this.page(),
      lang: this.language.current()
    });
  }

  plural(key: string, count: number, fallback: string): string { return this.language.plural(key, count, fallback); }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }
}

interface PropertyFilters {
  q: string; type: string; beds: string; minPrice: number | null; maxPrice: number | null;
  page: number; lang: string;
}
