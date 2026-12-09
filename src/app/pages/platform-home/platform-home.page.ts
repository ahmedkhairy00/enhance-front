import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../core/language.service';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxSection } from '../../shared/nx-section/nx-section';

/**
 * The platform's own front page. It sells the product to the person who signs for it - the owner of a brokerage or
 * the sales director who runs the team - and it is not a workspace site: no property search, no listings, no
 * viewings. A customer's own site is served at /s/<slug>, which is where the template lives.
 */
@Component({
  selector: 'app-platform-home',
  imports: [RouterLink, NxSection, NxEyebrow, NxButton],
  template: `
    <header class="top">
      <a class="top__brand" routerLink="/">{{ t('product.brand', 'Enhance') }}</a>
      <nav class="top__nav">
        <a class="top__link" routerLink="/contact">{{ t('product.talk', 'Talk to us') }}</a>
        <a routerLink="/signup"><nx-button size="md">{{ t('product.trial', 'Start a trial') }}</nx-button></a>
      </nav>
    </header>

    <nx-section surface="dark" [tight]="true">
      <div class="hero">
        <nx-eyebrow>{{ t('product.eyebrow', 'FOR REAL ESTATE BROKERAGES') }}</nx-eyebrow>
        <h1 class="type-display">{{ t('product.title', 'The place your brokerage works from.') }}</h1>
        <p class="hero__sub">{{ t('product.sub', 'Listings, enquiries, viewings, contracts and the site that carries them, in one workspace your team signs into every morning.') }}</p>
        <div class="hero__actions">
          <a routerLink="/signup"><nx-button size="lg">{{ t('product.trial', 'Start a trial') }}</nx-button></a>
          <a routerLink="/contact"><nx-button size="lg" variant="outline">{{ t('product.talk', 'Talk to us') }}</nx-button></a>
        </div>
      </div>
    </nx-section>

    <nx-section surface="light">
      <h2 class="type-h2">{{ t('product.whatTitle', 'What the workspace holds') }}</h2>
      <ul class="cards">
        @for (card of cards; track card.title) {
          <li class="card">
            <h3 class="card__title">{{ card.title }}</h3>
            <p class="card__body">{{ card.body }}</p>
          </li>
        }
      </ul>
    </nx-section>

    <nx-section surface="dark">
      <div class="split">
        <div>
          <h2 class="type-h2">{{ t('product.whoTitle', 'Who it is for') }}</h2>
          <p class="lede">{{ t('product.whoBody', 'Brokerages selling at the top of the market in Egypt, the UAE and the Gulf. The owner signs, the sales director runs the desk, the advisors work the enquiries, and marketing publishes the site.') }}</p>
        </div>
        <ul class="roles">
          @for (role of roles; track role.name) {
            <li><strong>{{ role.name }}</strong><span>{{ role.line }}</span></li>
          }
        </ul>
      </div>
    </nx-section>

    <figure class="band">
      <img src="assets/images/hero-2.jpg" alt="" />
    </figure>

    <nx-section surface="raised">
      <h2 class="type-h2">{{ t('product.dayTitle', 'A day with it') }}</h2>
      <ol class="day">
        @for (step of day; track step.when) {
          <li>
            <span class="day__when">{{ step.when }}</span>
            <p class="day__what">{{ step.what }}</p>
          </li>
        }
      </ol>
    </nx-section>

    <nx-section surface="light">
      <div class="evidence">
        <div>
          <h2 class="type-h2">{{ t('product.evidenceTitle', 'What the desk looks like') }}</h2>
          <p class="lede">{{ t('product.evidenceBody', 'The enquiries screen from a workspace: each one with the unit it came from, the advisor who owns it and where it stands.') }}</p>
        </div>
        <figure class="evidence__shot">
          <img src="assets/images/backoffice.png" alt="The back office of a workspace, with its enquiries and the team's figures." />
        </figure>
      </div>
    </nx-section>

    <nx-section surface="dark">
      <h2 class="type-h2">{{ t('product.gateTitle', 'What it does, and what it does not') }}</h2>
      <div class="gate">
        <div>
          <h3 class="gate__head">{{ t('product.gets', 'What a brokerage gets') }}</h3>
          <ul class="gate__list">
            @for (line of gets; track line) { <li>{{ line }}</li> }
          </ul>
        </div>
        <div>
          <h3 class="gate__head gate__head--muted">{{ t('product.nots', 'What it does not do') }}</h3>
          <ul class="gate__list gate__list--muted">
            @for (line of nots; track line) { <li>{{ line }}</li> }
          </ul>
        </div>
      </div>
    </nx-section>

    <nx-section surface="raised">
      <div class="close">
        <h2 class="type-h2">{{ t('product.closeTitle', 'Start with your own workspace') }}</h2>
        <p class="lede">{{ t('product.closeBody', 'Publish a listing, take an enquiry and print a contract before you decide anything.') }}</p>
        <div class="hero__actions">
          <a routerLink="/signup"><nx-button size="lg">{{ t('product.trial', 'Start a trial') }}</nx-button></a>
          <a routerLink="/contact"><nx-button size="lg" variant="outline">{{ t('product.talk', 'Talk to us') }}</nx-button></a>
        </div>
      </div>
    </nx-section>

    <footer class="foot">
      <p class="foot__brand">{{ t('product.brand', 'Enhance') }}</p>
      <p class="foot__line">{{ t('product.foot', 'A workspace for real estate brokerages.') }}</p>
    </footer>
  `,
  styleUrl: './platform-home.page.scss'
})
export class PlatformHomePage {
  private readonly language = inject(LanguageService);
  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  readonly cards = [
    { title: 'Listings and projects', body: 'Units and off-plan projects with their photographs, plans, price and status, published to your own site the moment you save them.' },
    { title: 'Enquiries', body: 'Every enquiry from the site, the portals and the phone lands in one place with the unit it came from, and is owned by a named advisor.' },
    { title: 'Viewings', body: 'A visitor picks a time from the advisor\'s own calendar. The booking appears in the workspace and in the advisor\'s diary.' },
    { title: 'Contracts', body: 'The paper itself: both parties, amounts, payment terms and dates, on your own wording, printed as a frozen copy or a PDF.' }
  ];

  readonly roles = [
    { name: 'Owner', line: 'Sees the figures, sets who may do what.' },
    { name: 'Sales director', line: 'Runs the desk and the follow-up.' },
    { name: 'Advisor', line: 'Works the enquiries they own.' },
    { name: 'Marketing', line: 'Publishes the site and the listings.' }
  ];

  readonly day = [
    { when: 'Morning', what: 'The overnight enquiries are waiting, each one already tied to a unit and an advisor.' },
    { when: 'Midday', what: 'A new unit goes up with its photographs; it is on the site before the photographer leaves.' },
    { when: 'Afternoon', what: 'A viewing is booked into an advisor\'s calendar from the site, and confirmed.' },
    { when: 'Evening', what: 'The owner reads the day: what came in, what was answered, what is still open.' }
  ];

  readonly gets = [
    'Listings and projects with their media, on your own site',
    'Enquiries that reach a named advisor',
    'Viewings booked online, into the advisor\'s calendar',
    'Contracts: the record, your own wording, a frozen copy per print and a PDF',
    'Reports on what the team did with what came in',
    'Five languages, Arabic right to left',
    'A public site for the workspace, at its own address',
    'A team with roles and permissions'
  ];

  readonly nots = [
    'Reservations or holds on a unit',
    'Offers and counter-offers',
    'Commission, payouts or accounting',
    'Rentals and tenancy management',
    'A document store beyond the contract paper',
    'Lead activity history and duplicate detection',
    'Portal publishing and a WhatsApp desk inside the app',
    'A forgotten-password link: changing a password needs you signed in'
  ];
}
