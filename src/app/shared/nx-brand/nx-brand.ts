import { Component, Input } from '@angular/core';

/** The mark: an arch drawn in gold, the same drawing from the favicon to the header. */
@Component({
  selector: 'nx-brand',
  template: `
    <svg class="mark" [attr.width]="size" [attr.height]="size" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path d="M12 40V22a12 12 0 0 1 24 0v18" fill="none" stroke="currentColor" stroke-width="1.6" />
      <path d="M18 40V23a6 6 0 0 1 12 0v17" fill="none" stroke="currentColor" stroke-width="1.6" opacity="0.55" />
      <line x1="8" y1="40" x2="40" y2="40" stroke="currentColor" stroke-width="1.6" />
      <circle cx="24" cy="14" r="1.6" fill="currentColor" />
    </svg>
  `,
  styles: [`
    :host { display: inline-flex; color: var(--color-semantic-text-accent); }
    .mark { display: block; }
  `]
})
export class NxBrand {
  @Input() size = 28;
}
