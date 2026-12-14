import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The shape of the front page, before it has any words.
 *
 * The build writes the platform's front page into the HTML a visitor is served, and the build has no reader: it
 * renders in the site's default language. An Arabic visitor was served a finished English page and then watched it
 * turn into the Arabic one when the bundle arrived - two pages, the first of them in a language they do not read.
 *
 * So the page renders this until it can render itself in the reader's own language: the bands and blocks in the
 * page's own proportions, and no words at all. The first paint is structure, and the only page the reader ever sees
 * is the one in their language. It is hidden from assistive technology because it says nothing; the page that
 * replaces it does the talking.
 */
@Component({
  selector: 'nx-page-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sk" aria-hidden="true">
      <div class="sk__bar">
        <span class="sk__block sk__brand"></span>
        <span class="sk__block sk__nav"></span>
        <span class="sk__block sk__cta"></span>
      </div>

      <div class="sk__hero">
        <div class="sk__inner">
          <span class="sk__block sk__eyebrow"></span>
          <span class="sk__block sk__title"></span>
          <span class="sk__block sk__title sk__title--short"></span>
          <span class="sk__block sk__line"></span>
          <span class="sk__block sk__line sk__line--short"></span>
          <span class="sk__block sk__button"></span>
        </div>
      </div>

      <div class="sk__band">
        <div class="sk__inner">
          <span class="sk__block sk__heading"></span>
          <div class="sk__cards">
            <span class="sk__block sk__card"></span>
            <span class="sk__block sk__card"></span>
            <span class="sk__block sk__card"></span>
          </div>
        </div>
      </div>

      <div class="sk__band">
        <div class="sk__inner">
          <span class="sk__block sk__heading"></span>
          <div class="sk__cards">
            <span class="sk__block sk__card"></span>
            <span class="sk__block sk__card"></span>
            <span class="sk__block sk__card"></span>
          </div>
        </div>
      </div>

      <div class="sk__band sk__band--tall">
        <div class="sk__inner">
          <span class="sk__block sk__heading"></span>
          <span class="sk__block sk__line"></span>
          <span class="sk__block sk__line sk__line--short"></span>
        </div>
      </div>
    </div>
  `,
  styleUrl: './nx-page-skeleton.scss'
})
export class NxPageSkeleton {}
