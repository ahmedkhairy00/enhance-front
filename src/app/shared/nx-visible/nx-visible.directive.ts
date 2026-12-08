import { Directive, Input, TemplateRef, ViewContainerRef, effect, inject } from '@angular/core';
import { PermissionsService } from '../../core/permissions.service';

/** *nxVisible="'site.testimonials'" renders the block only when the server says it is visible. */
@Directive({ selector: '[nxVisible]', standalone: true })
export class NxVisible {
  private readonly template = inject(TemplateRef<unknown>);
  private readonly container = inject(ViewContainerRef);
  private readonly permissions = inject(PermissionsService);
  private key = '';
  private rendered = false;

  constructor() {
    effect(() => {
      this.permissions.states();
      this.render();
    });
  }

  @Input('nxVisible') set componentKey(value: string) {
    this.key = value;
    this.render();
  }

  private render(): void {
    if (!this.key) return;
    const visible = this.permissions.visible(this.key);
    if (visible && !this.rendered) {
      this.container.createEmbeddedView(this.template);
      this.rendered = true;
    } else if (!visible && this.rendered) {
      this.container.clear();
      this.rendered = false;
    }
  }
}
