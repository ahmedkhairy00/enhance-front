import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { PropertySummary } from '../../core/models';
import { NxBadge } from '../nx-badge/nx-badge';

@Component({
  selector: 'nx-property-card',
  imports: [RouterLink, DecimalPipe, NxBadge],
  template: `
    <a class="card" [routerLink]="['/properties', property().slug]">
      <div class="card__media">
        <img [src]="image()" [alt]="property().title" loading="lazy" width="800" height="600"
             [style.background-image]="property().coverLqip ? 'url(' + property().coverLqip + ')' : null"
             (error)="imageFailed($event)" />
        <div class="card__badges">
          <nx-badge [tone]="tone(property().status)">{{ statusLabel(property().status) }}</nx-badge>
        </div>
      </div>
      <div class="card__body">
        <p class="card__type">{{ property().type }} · {{ property().city }}</p>
        <h3 class="card__title">{{ property().title }}</h3>
        <p class="card__price">{{ property().price | number: '1.0-0' }} {{ property().currency }}</p>
        <ul class="card__facts">
          <li>{{ property().bedrooms }} {{ 'bed' }}</li>
          <li>{{ property().bathrooms }} {{ 'bath' }}</li>
          <li>{{ property().areaSqm | number: '1.0-0' }} m²</li>
        </ul>
      </div>
    </a>
  `,
  styleUrl: './nx-property-card.scss'
})
export class NxPropertyCard {
  readonly property = input.required<PropertySummary>();

  /**
   * A home without a photograph still needs one, or the grid turns into a wall of empty boxes. The bundled set
   * is picked by slug, so the same home always shows the same picture instead of changing on every render.
   */
  readonly image = computed(() => this.property().coverUrl || this.bundled());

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
    return `/assets/images/card-${(sum % 6) + 1}.jpg`;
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
    return status.charAt(0).toUpperCase() + status.slice(1);
  }
}
