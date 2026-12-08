import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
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
  readonly sections = computed<Section[]>(() => this.content.page('offering')?.sections ?? []);

  async ngOnInit(): Promise<void> {
    if (!this.content.site()) await this.content.load();
  }
}
