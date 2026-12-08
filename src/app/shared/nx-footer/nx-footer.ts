import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';

@Component({
  selector: 'nx-footer',
  imports: [RouterLink],
  template: `
    <footer class="footer">
      <div class="container footer__grid">
        <div>
          <p class="footer__brand">{{ brandName() }}</p>
          <p class="footer__tagline">{{ tagline() }}</p>
        </div>
        <div>
          <p class="footer__heading">{{ t('footer.explore', 'Explore') }}</p>
          @for (item of navigation(); track item.id) {
            <a class="footer__link" [routerLink]="item.url">{{ item.label }}</a>
          }
        </div>
        <div>
          <p class="footer__heading">{{ t('footer.contact', 'Contact') }}</p>
          <a class="footer__link" [href]="'mailto:' + settings('contact.email')">{{ settings('contact.email') }}</a>
          <a class="footer__link" [href]="'tel:' + settings('contact.phone')">{{ settings('contact.phone') }}</a>
          <p class="footer__text">{{ settings('contact.address') }}</p>
          <p class="footer__text">{{ settings('contact.hours') }}</p>
        </div>
      </div>
      <div class="container footer__base">
        <p>{{ year }} {{ brandName() }}. {{ settings('footer.note') }}</p>
        <p class="footer__lang">{{ language.current() }}</p>
      </div>
    </footer>
  `,
  styleUrl: './nx-footer.scss'
})
export class NxFooter {
  readonly content = inject(ContentService);
  readonly language = inject(LanguageService);
  readonly year = new Date().getFullYear();
  readonly brandName = computed(() => this.content.settings('brand.name', 'Enhance'));
  readonly tagline = computed(() => this.content.settings('brand.tagline', ''));
  readonly navigation = computed(() => this.content.site()?.navigation ?? []);
  t(key: string, fallback: string): string { return this.language.t(key, fallback); }
  settings(key: string): string { return this.content.settings(key, ''); }
}
