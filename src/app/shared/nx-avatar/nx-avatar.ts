import { Component, HostBinding, Input } from '@angular/core';
import { mediaUrl } from '../../core/media-url';

/** A person's photo, or their initials when there is none. Never an empty circle. */
@Component({
  selector: 'nx-avatar',
  template: `
    @if (photo) {
      <img [src]="photo" [alt]="name" [width]="size" [height]="size" loading="lazy" />
    } @else {
      <span class="initials" [style.font-size.px]="size * 0.36" aria-hidden="true">{{ initials }}</span>
    }
  `,
  styles: [`
    :host {
      display: inline-flex;
      box-sizing: border-box;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      border-radius: 50%;
      border: var(--border-width-hairline) solid var(--color-semantic-border-on-dark);
      background: var(--color-semantic-action-ghost);
      color: var(--color-semantic-text-accent);
      font-family: var(--font-family-mono);
      letter-spacing: 0.06em;
      flex: none;
    }
    img { width: 100%; height: 100%; object-fit: cover; }
    .initials { line-height: 1; text-transform: uppercase; }
  `]
})
export class NxAvatar {
  @Input() src: string | null = null;
  @Input() name = '';
  @Input() size = 36;

  @HostBinding('style.width.px') get width(): number { return this.size; }
  @HostBinding('style.height.px') get height(): number { return this.size; }
  @HostBinding('attr.aria-label') get label(): string { return this.name; }
  @HostBinding('attr.role') get role(): string { return 'img'; }

  /** A stored photo arrives as /media/..., which needs the API host in front of it. */
  get photo(): string | null { return mediaUrl(this.src); }

  get initials(): string {
    return this.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part[0])
      .join('');
  }
}
