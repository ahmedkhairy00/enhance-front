import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';
import { Section, SectionItem } from '../../core/models';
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
      <a class="top__brand" routerLink="/">Enhance</a>
      <nav class="top__nav">
        <a class="top__link" routerLink="/contact">{{ secondary() }}</a>
        <a routerLink="/signup"><nx-button size="md">{{ primary() }}</nx-button></a>
      </nav>
    </header>

    <nx-section surface="dark" [tight]="true">
      <div class="hero">
        <nx-eyebrow [text]="w('hero', 'eyebrow', 'FOR REAL ESTATE BROKERAGES')" />
        <h1 class="type-display">{{ w('hero', 'title', 'The place your brokerage works from.') }}</h1>
        <p class="hero__sub">{{ w('hero', 'subtitle', 'Listings, enquiries, viewings, contracts and the site that carries them, in one workspace your team signs into every morning.') }}</p>
        <div class="hero__actions">
          <a routerLink="/signup"><nx-button size="lg">{{ primary() }}</nx-button></a>
          <a routerLink="/contact"><nx-button size="lg" variant="outline">{{ secondary() }}</nx-button></a>
        </div>
      </div>
    </nx-section>

    <nx-section surface="light">
      <h2 class="type-h2">{{ w('holds', 'title', 'What the workspace holds') }}</h2>
      <ul class="cards">
        @for (card of cardList(); track card.title) {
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
          <h2 class="type-h2">{{ w('who', 'title', 'Who it is for') }}</h2>
          <p class="lede">{{ w('who', 'subtitle', 'Brokerages selling at the top of the market in Egypt, the UAE and the Gulf. The owner signs, the sales director runs the desk, the advisors work the enquiries, and marketing publishes the site.') }}</p>
        </div>
        <ul class="roles">
          @for (role of roleList(); track role.name) {
            <li><strong>{{ role.name }}</strong><span>{{ role.line }}</span></li>
          }
        </ul>
      </div>
    </nx-section>

    <figure class="band">
      <img src="assets/images/hero-2.jpg" alt="" />
    </figure>

    <nx-section surface="raised">
      <h2 class="type-h2">{{ w('day', 'title', 'A day with it') }}</h2>
      <ol class="day">
        @for (step of dayList(); track step.when) {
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
          <h2 class="type-h2">{{ w('evidence', 'title', 'What the desk looks like') }}</h2>
          <p class="lede">{{ w('evidence', 'subtitle', 'The enquiries screen from a workspace: each one with the unit it came from, the advisor who owns it and where it stands.') }}</p>
        </div>
        <figure class="evidence__shot">
          <img [src]="evidenceShot()" alt="The back office of a workspace, with its enquiries and the team's figures." />
        </figure>
      </div>
    </nx-section>

    <nx-section surface="dark">
      <h2 class="type-h2">{{ w('gate', 'title', t('platform.gate.title', 'What it does, and what it does not')) }}</h2>
      <div class="gate">
        <div>
          <h3 class="gate__head">{{ w('gate-gets', 'title', t('platform.gate.gets', 'What a brokerage gets')) }}</h3>
          <ul class="gate__list">
            @for (line of getsList(); track line) { <li>{{ line }}</li> }
          </ul>
        </div>
        <div>
          <h3 class="gate__head gate__head--muted">{{ w('gate-nots', 'title', t('platform.gate.nots', 'What it does not do')) }}</h3>
          <ul class="gate__list gate__list--muted">
            @for (line of notsList(); track line) { <li>{{ line }}</li> }
          </ul>
        </div>
      </div>
    </nx-section>

    <nx-section surface="raised">
      <div class="close">
        <h2 class="type-h2">{{ w('close', 'title', 'Start with your own workspace') }}</h2>
        <p class="lede">{{ w('close', 'subtitle', 'Publish a listing, take an enquiry and print a contract before you decide anything.') }}</p>
        <div class="hero__actions">
          <a routerLink="/signup"><nx-button size="lg">{{ w('close', 'actionLabel', primary()) }}</nx-button></a>
          <a routerLink="/contact"><nx-button size="lg" variant="outline">{{ secondary() }}</nx-button></a>
        </div>
      </div>
    </nx-section>

    <footer class="foot">
      <p class="foot__brand">Enhance</p>
      <p class="foot__line">{{ t('platform.foot', 'A workspace for real estate brokerages.') }}</p>
    </footer>
  `,
  styleUrl: './platform-home.page.scss'
})
export class PlatformHomePage {
  private readonly language = inject(LanguageService);
  private readonly content = inject(ContentService);

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /** The platform's own page, written in the copy table so the seeder owns the words and a translator sees them. */
  private readonly page = computed<Section[]>(() => {
    const pages = this.content.site()?.pages ?? [];
    return (pages.find(page => page.slug === 'platform')?.sections ?? []) as Section[];
  });

  /** The evidence block is a photograph of the product itself, so it is shot in the reader's language. */
  readonly evidenceShot = computed(() => {
    const lang = this.language.current();
    return ['en', 'ar', 'de', 'es', 'fr'].includes(lang) ? `assets/images/backoffice-${lang}.png` : 'assets/images/backoffice-en.png';
  });

  /** The primary button's word: the copy table when the content route carries it, the dictionary otherwise. */
  readonly primary = computed(() => this.w('hero', 'actionLabel', this.t('platform.startTrial', 'Start a trial')));

  /** The second button's word: the copy table when the content route carries it, the dictionary otherwise. */
  readonly secondary = computed(() => this.w('hero', 'secondaryLabel', this.t('platform.talkToUs', 'Talk to us')));

  private sec(key: string): Section | null { return this.page().find(section => section.key === key) ?? null; }

  /** One field of one section, in the reader's language, with the word this file carries as the last resort. */
  w(key: string, field: string, fallback: string): string {
    const value = (this.sec(key) as unknown as Record<string, unknown> | null)?.[field];
    return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
  }

  /** The items the copy table holds for a section, or none when the page has not been seeded yet. */
  private items(key: string): SectionItem[] { return (this.sec(key)?.items ?? []) as SectionItem[]; }

  readonly cardList = computed(() => {
    const items = this.items('holds');
    return items.length ? items.map(item => ({ title: item.title, body: item.body ?? '' })) : this.cards;
  });

  readonly roleList = computed(() => {
    const items = this.items('who');
    return items.length ? items.map(item => ({ name: item.title, line: item.body ?? '' })) : this.roles;
  });

  readonly dayList = computed(() => {
    const items = this.items('day');
    return items.length ? items.map(item => ({ when: item.title, what: item.body ?? '' })) : this.day;
  });

  readonly getsList = computed(() => {
    const items = this.items('gate-gets');
    return items.length ? items.map(item => item.title) : this.gets;
  });

  readonly notsList = computed(() => {
    const items = this.items('gate-nots');
    return items.length ? items.map(item => item.title) : this.nots;
  });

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
