import { Component, input } from '@angular/core';

@Component({
  selector: 'nx-section',
  template: `
    <section [id]="anchor()" [class]="surfaceClass()" [class.section--tight]="tight()">
      <div class="container"><ng-content /></div>
    </section>
  `,
  styleUrl: './nx-section.scss'
})
export class NxSection {
  readonly surface = input<'dark' | 'light' | 'raised'>('dark');
  readonly anchor = input<string | null>(null);
  readonly tight = input(false);
  surfaceClass(): string {
    return this.surface() === 'light' ? 'surface-light' : this.surface() === 'raised' ? 'surface-raised' : 'surface-dark';
  }
}
