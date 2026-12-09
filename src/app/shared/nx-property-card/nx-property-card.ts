import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { PropertySummary } from '../../core/models';
import { NxBadge } from '../nx-badge/nx-badge';
import { LanguageService } from '../../core/language.service';
import { mediaUrl } from '../../core/media-url';

@Component({
  selector: 'nx-property-card',
  imports: [RouterLink, DecimalPipe, NxBadge],
  template: `
    <a class="card" [routerLink]="['/properties', property().slug]">
      <div class="card__media">
        <img [src]="image()" [alt]="property().title" loading="lazy" width="800" height="600"
             [style.background-image]="lqip() ? 'url(' + lqip() + ')' : null"
             (error)="imageFailed($event)" />
        <div class="card__badges">
          <nx-badge [tone]="tone(property().status)">{{ statusLabel(property().status) }}</nx-badge>
        </div>
      </div>
      <div class="card__body">
        <!-- Each half is isolated, so a Latin word beside an Arabic one keeps the order type-then-city in both
             directions instead of letting the bidi algorithm reorder the line. -->
        <p class="card__type"><bdi>{{ typeLabel() }}</bdi><span class="card__sep" aria-hidden="true">·</span><bdi>{{ cityLabel() }}</bdi></p>
        <h3 class="card__title">{{ property().title }}</h3>
        <!-- Specs sit above the price, as icons in a row, the way the reference sets them. -->
        <ul class="card__facts">
          <li>
            <svg class="card__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M3 18v-5h18v5M3 13V8m0 5h18M7 13v-2.5h4.5V13" />
            </svg>
            <span>{{ property().bedrooms }}</span>
            <span class="sr-only">{{ t('property.beds', '') }}</span>
          </li>
          <li>
            <svg class="card__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M4 12h16v6H4zM7 12V6h4a2 2 0 0 1 2 2v4M6 18v2M18 18v2" />
            </svg>
            <span>{{ property().bathrooms }}</span>
            <span class="sr-only">{{ t('property.baths', '') }}</span>
          </li>
          <li>
            <svg class="card__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M4 4h16v16H4zM4 9h16M9 9v11" />
            </svg>
            <span>{{ property().areaSqm | number: '1.0-0' }} m²</span>
            <span class="sr-only">{{ t('property.area', '') }}</span>
          </li>
        </ul>
        <div class="card__foot">
          <div class="card__pricing">
            <p class="card__price">{{ property().price | number: '1.0-0' }}</p>
            <p class="card__currency">{{ property().currency }}</p>
          </div>
          <span class="card__cta">
            {{ t('properties.overview', '') }}
            <svg class="card__chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </span>
        </div>
      </div>
    </a>
  `,
  styleUrl: './nx-property-card.scss'
})
export class NxPropertyCard {
  readonly property = input.required<PropertySummary>();
  private readonly language = inject(LanguageService);

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /** A catalogue value the dictionary knows reads in the reader's language; anything else shows as recorded. */
  private label(prefix: string, value: string): string {
    const camel = value.replace(/[^a-zA-Z]+(.)?/g, (_, next: string) => (next ? next.toUpperCase() : ''));
    const key = prefix + camel.charAt(0).toLowerCase() + camel.slice(1);
    return this.t(key, value);
  }

  readonly typeLabel = computed(() => this.label('property.type.', this.property().type));
  readonly cityLabel = computed(() => this.label('city.', this.property().city));

  /**
   * A home without a photograph still needs one, or the grid turns into a wall of empty boxes. The bundled set
   * is picked by slug, so the same home always shows the same picture instead of changing on every render.
   */
  readonly image = computed(() => mediaUrl(this.property().coverUrl) ?? this.bundled());

  readonly lqip = computed(() => mediaUrl(this.property().coverLqip));

  /** A cover that no longer resolves must not leave an empty box in the grid. */
  imageFailed(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img.dataset['fallback'] === 'true') return;
    img.dataset['fallback'] = 'true';
    img.removeAttribute('style');
    img.src = this.bundled();
  }

  private bundled(): string {
    let sum = 0;
    for (const char of this.property().slug) sum = (sum * 31 + char.charCodeAt(0)) % 100003;
    return `/assets/images/photos/property-${(sum % 5) + 1}.jpg`;
  }

  tone(status: string): 'available' | 'reserved' | 'sold' | 'offplan' | 'neutral' {
    switch (status) {
      case 'available': return 'available';
      case 'reserved': return 'reserved';
      case 'sold': return 'sold';
      case 'offplan': return 'offplan';
      default: return 'neutral';
    }
  }

  statusLabel(status: string): string {
    return this.t(`property.status.${status}`, status.charAt(0).toUpperCase() + status.slice(1));
  }
}
