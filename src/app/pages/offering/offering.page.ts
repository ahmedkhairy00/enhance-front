import { Component, OnInit, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { siteSlug } from '../../core/site-context';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';
import { Section } from '../../core/models';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxButton } from '../../shared/nx-button/nx-button';

@Component({
  selector: 'app-offering',
  imports: [RouterLink, NxSection, NxEyebrow, NxButton],
  template: `
    @if (sections().length === 0) {
      <nx-section surface="dark" data-empty-state="content-missing">
        <h1 class="type-display-xl">{{ t('nav.offering', 'What we offer') }}</h1>
        <p class="type-body-lg muted-on-dark lead">{{ failed() && inBrowser ? t('error.serverUnreachable', 'The server cannot be reached right now. Check your connection and try again in a moment.') : t('common.loading', 'Loading content') }}</p>
      </nx-section>
    }
    @for (section of sections(); track section.id) {
      @switch (section.kind) {
        @case ('hero') {
          <nx-section surface="dark">
            <nx-eyebrow [text]="section.eyebrow || ''" />
            <h1 class="type-display-xl">{{ section.title }}</h1>
            <p class="type-body-lg muted-on-dark lead">{{ section.subtitle }}</p>
            @if (section.actionLabel) {
              <a [routerLink]="section.actionUrl || '/properties'"><nx-button size="lg">{{ section.actionLabel }}</nx-button></a>
            }
          </nx-section>
        }
        @case ('richtext') {
          <nx-section surface="light">
            <div class="block">
              <nx-eyebrow [text]="section.eyebrow || ''" [onLight]="true" />
              <h2 class="type-h1">{{ section.title }}</h2>
              <p class="type-body-lg muted-on-light">{{ section.body }}</p>
            </div>
          </nx-section>
        }
        @case ('offering') {
          <nx-section surface="raised">
            <h2 class="type-h1">{{ section.title }}</h2>
            <div class="items">
              @for (item of section.items; track item.id) {
                <article>
                  <span class="items__index">{{ item.value }}</span>
                  <h3 class="type-h3">{{ item.title }}</h3>
                  <p class="muted-on-dark">{{ item.body }}</p>
                </article>
              }
            </div>
          </nx-section>
        }
        @case ('stats') {
          <nx-section surface="light" [tight]="true">
            <nx-eyebrow [text]="section.eyebrow || ''" [onLight]="true" />
            <h2 class="type-h2">{{ section.title }}</h2>
            <dl class="stack">
              @for (item of section.items; track item.id) {
                <div><dt>{{ item.label }}</dt><dd>{{ item.value }}</dd></div>
              }
            </dl>
          </nx-section>
        }
        @case ('cta') {
          <nx-section surface="dark" [tight]="true">
            <div class="cta">
              <div>
                <h2 class="type-h1">{{ section.title }}</h2>
                <p class="type-body-lg muted-on-dark">{{ section.subtitle }}</p>
              </div>
              @if (section.actionLabel) {
                <a [routerLink]="section.actionUrl || '/contact'"><nx-button size="lg">{{ section.actionLabel }}</nx-button></a>
              }
            </div>
          </nx-section>
        }
      }
    }
  `,
  styleUrl: './offering.page.scss'
})
export class OfferingPage implements OnInit {
  private readonly content = inject(ContentService);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  readonly sections = computed<Section[]>(() => this.content.page('offering')?.sections ?? []);
  readonly t = (key: string, fallback: string): string => this.language.t(key, fallback);
  /**
   * The page never shows a header, a footer and a black band between them. While the content is on its way the
   * visitor reads that it is coming, and if the API never answers they read that it could not be reached - a
   * sentence instead of an empty screen.
   */
  readonly failed = this.content.error;
  /**
   * The prerender runs without a network, so its first render always ends in a failed load. What it ships says the
   * content is coming; only a browser that has actually tried and failed says the server cannot be reached.
   */
  readonly inBrowser = typeof window !== 'undefined';
  readonly loading = this.content.loading;

  async ngOnInit(): Promise<void> {
    if (!this.content.site()) await this.content.load();
    // A public visitor never lands on a header, a footer and nothing between them. On a workspace's own site this
    // page sells the software rather than its homes, so when the workspace has nothing on it the address sends the
    // visitor to the site's own front page instead of showing an empty band. The platform's own copy of this page
    // keeps its address: its content is ours to write, and an empty screen here would be our omission, not a
    // visitor's dead end.
    if (siteSlug() !== null && this.sections().length === 0) {
      await this.router.navigate(['/'], { replaceUrl: true });
    }
  }
}
