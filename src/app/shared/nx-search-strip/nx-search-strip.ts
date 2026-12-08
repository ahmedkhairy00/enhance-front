import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LanguageService } from '../../core/language.service';
import { PROPERTY_TYPES } from '../../core/models';
import { NxButton } from '../nx-button/nx-button';

/**
 * The search strip that sits on the seam between the hero and the catalogue: a place to type, the three filters
 * the catalogue actually understands, and one button that carries them to the results page.
 *
 * It is a real form over real filters. Every choice lands in the address of the properties page, so a search can
 * be linked to and shared, and nothing here pretends to filter what the API cannot filter.
 */
@Component({
  selector: 'nx-search-strip',
  imports: [NxButton],
  template: `
    <div class="container strip-wrap">
      <form class="strip" (submit)="submit($event)" [attr.aria-label]="t('hero.searchLabel', '')">
        <label class="strip__cell strip__cell--place">
          <span class="strip__label">{{ t('properties.search', '') }}</span>
          <input class="strip__control" type="search" name="q" [placeholder]="t('hero.searchPlaceholder', '')"
            [value]="place()" (input)="place.set(read($event))" />
        </label>

        <label class="strip__cell">
          <span class="strip__label">{{ t('properties.type', '') }}</span>
          <select class="strip__control" name="type" [value]="type()" (change)="type.set(read($event))">
            <option value="">{{ t('properties.any', '') }}</option>
            @for (option of types; track option) {
              <option [value]="option">{{ option }}</option>
            }
          </select>
        </label>

        <label class="strip__cell">
          <span class="strip__label">{{ t('properties.beds', '') }}</span>
          <select class="strip__control" name="beds" [value]="beds()" (change)="beds.set(read($event))">
            <option value="">{{ t('properties.any', '') }}</option>
            @for (option of [1, 2, 3, 4, 5]; track option) {
              <option [value]="option">{{ option }}+</option>
            }
          </select>
        </label>

        <label class="strip__cell">
          <span class="strip__label">{{ t('properties.price', '') }}</span>
          <select class="strip__control" name="price" [value]="price()" (change)="price.set(read($event))">
            <option value="">{{ t('properties.any', '') }}</option>
            @for (band of bands; track band.max) {
              <option [value]="band.max">{{ band.label }}</option>
            }
          </select>
        </label>

        <div class="strip__submit">
          <nx-button type="submit" size="lg">{{ t('hero.search', '') }}</nx-button>
        </div>
      </form>
    </div>
  `,
  styleUrl: './nx-search-strip.scss'
})
export class NxSearchStrip {
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);

  readonly types = PROPERTY_TYPES;
  readonly place = signal('');
  readonly type = signal('');
  readonly beds = signal('');
  readonly price = signal('');

  /**
   * Price bands, written as plain numbers in the reader's own digits. The catalogue's currency is the
   * workspace's, so a band says what it covers and the results page shows the prices themselves.
   */
  readonly bands = [
    { max: 1000000, label: this.compact(0) + ' – ' + this.compact(1000000) },
    { max: 3000000, label: this.compact(1000000) + ' – ' + this.compact(3000000) },
    { max: 6000000, label: this.compact(3000000) + ' – ' + this.compact(6000000) },
    { max: 10000000, label: this.compact(6000000) + ' – ' + this.compact(10000000) },
    { max: 0, label: this.compact(10000000) + '+' }
  ];

  private compact(value: number): string {
    return new Intl.NumberFormat(this.language.current(), { notation: 'compact', maximumFractionDigits: 0 }).format(value);
  }

  read(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  submit(event: Event): void {
    event.preventDefault();
    const queryParams: Record<string, string> = {};
    if (this.place().trim()) queryParams['q'] = this.place().trim();
    if (this.type()) queryParams['type'] = this.type();
    if (this.beds()) queryParams['beds'] = this.beds();
    if (this.price()) queryParams['maxPrice'] = this.price();
    void this.router.navigate(['/properties'], { queryParams });
  }
}
