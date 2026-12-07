import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'nx-badge',
  template: `<span [class]="classes()"><ng-content /></span>`,
  styleUrl: './nx-badge.scss'
})
export class NxBadge {
  readonly tone = input<'neutral' | 'available' | 'reserved' | 'sold' | 'offplan' | 'accent'>('neutral');
  readonly onLight = input(false);
  readonly classes = computed(() => ['badge', `badge--${this.tone()}`, this.onLight() ? 'badge--on-light' : ''].join(' '));
}
