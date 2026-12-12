import { Section, SectionItem } from './models';

/**
 * The composed home page: what a workspace with no content of its own shows.
 *
 * This is the front's single definition of that page. The home page renders it, and the hero editor sends the
 * same list to the API as `seedSections`, so the first hero save on an empty page writes the page the visitor was
 * already looking at instead of replacing it with a bare hero. One definition, so the two cannot drift apart.
 *
 * Nothing here is a claim about the business: the numbers come from the catalogue itself, and the words come from
 * the interface strings in the visitor's language.
 */
export interface ComposedHomeContext {
  /** An interface string in the visitor's language. */
  t: (key: string, fallback: string) => string;
  /** A brand setting, with the fallback used when the workspace has not set one. */
  setting: (key: string, fallback?: string) => string;
  /** Whether the workspace has staff accounts, so the advisors section is part of the page. */
  hasTeam: boolean;
}

export function composedHomeSections(ctx: ComposedHomeContext): Section[] {
    const item = (index: number, title: string, body: string): SectionItem => ({
      id: `default-${index}`, title, body, value: String(index).padStart(2, '0'),
      label: null, icon: null, imageUrl: null, url: null
    });

    return [
      {
        id: 'default-hero', key: 'home-hero', kind: 'hero',
        eyebrow: ctx.t('home.hero.eyebrow', 'Luxury real estate'),
        title: ctx.setting('brand.tagline') || ctx.t('home.hero.title', 'Homes worth the move'),
        subtitle: ctx.t('home.hero.subtitle', 'A curated catalogue of homes, with verified pricing, honest photography and an advisor who answers.'),
        body: null, imageUrl: null,
        actionLabel: ctx.t('home.hero.cta', 'Browse properties'), actionUrl: '/properties',
        items: [
          item(1, ctx.t('home.hero.point1.title', 'Verified listings'), ctx.t('home.hero.point1.body', 'Every home is inspected before it is published.')),
          item(2, ctx.t('home.hero.point2.title', 'Direct advisors'), ctx.t('home.hero.point2.body', 'You talk to the advisor who knows the building.')),
          item(3, ctx.t('home.hero.point3.title', 'Clear pricing'), ctx.t('home.hero.point3.body', 'Price, currency and status stated up front.'))
        ]
      },
      {
        id: 'default-featured', key: 'home-featured', kind: 'featuredproperties',
        eyebrow: ctx.t('home.featured.eyebrow', 'Selected homes'),
        title: ctx.t('home.featured.title', 'Featured properties'),
        subtitle: ctx.t('home.featured.subtitle', 'Hand-picked from the catalogue this week.'),
        body: null, imageUrl: null,
        actionLabel: ctx.t('home.featured.cta', 'View all properties'), actionUrl: '/properties',
        items: []
      },
      {
        id: 'default-projects', key: 'home-projects', kind: 'projects',
        eyebrow: ctx.t('home.projects.eyebrow', 'Developments'),
        title: ctx.t('home.projects.title', 'Landmark projects'),
        subtitle: ctx.t('home.projects.subtitle', 'New developments we represent, with availability and completion dates.'),
        body: null, imageUrl: null,
        actionLabel: ctx.t('home.projects.cta', 'See all projects'), actionUrl: '/projects',
        items: []
      },
      // No figures section here: the composed page counts the catalogue in the band under its hero,
      // and the same two numbers twice on one page read as padding rather than as information.

      {
        id: 'default-offering', key: 'home-offering', kind: 'offering',
        eyebrow: ctx.t('home.offering.eyebrow', 'What we do for you'),
        title: ctx.t('home.offering.title', 'Homes, viewings|and someone to ask'),
        subtitle: ctx.t('home.offering.subtitle', "Search the catalogue, book a viewing into an advisor's diary, and keep one person on your search from the first call to the keys."),
        body: null, imageUrl: null,
        actionLabel: ctx.t('home.offering.cta', 'Browse homes'), actionUrl: '/properties',
        items: [
          item(1, ctx.t('home.offering.item1.title', 'Search the catalogue'), ctx.t('home.offering.item1.body', 'Filter on district, type, price and bedrooms, and open any home with its photographs, its price and status, and the advisor who knows it.')),
          item(2, ctx.t('home.offering.item2.title', 'Book a viewing'), ctx.t('home.offering.item2.body', "Pick a time from the advisor's diary on the unit page, and the confirmation reaches you without a phone call.")),
          item(3, ctx.t('home.offering.item3.title', 'One advisor on your search'), ctx.t('home.offering.item3.body', 'The person who answers knows the building and stays with you from the first call to the keys.')),
          item(4, ctx.t('home.offering.item4.title', 'The districts you ask for'), ctx.t('home.offering.item4.body', 'Written the way buyers ask: by district name, with the price in the currency you quote.'))
        ]
      },
      // Advisors are staff accounts, so a workspace that has them shows them even before anyone composes a page:
      // the composed page is the shop front a new brokerage gets, and its people are the most human thing on it.
      ...(ctx.hasTeam ? [{
        id: 'default-team', key: 'home-team', kind: 'team',
        eyebrow: ctx.t('home.team.eyebrow', 'The people'),
        title: ctx.t('home.team.title', 'Meet our|advisors'),
        subtitle: null, body: null, imageUrl: null, actionLabel: null, actionUrl: null, items: []
      } as Section] : []),
      {
        id: 'default-contact', key: 'home-contact', kind: 'contact',
        eyebrow: ctx.t('home.contact.eyebrow', 'Contact'),
        title: ctx.t('home.contact.title', 'Talk to an advisor'),
        subtitle: ctx.t('home.contact.subtitle', 'Tell us what you are looking for and we will come back with a short list.'),
        body: null, imageUrl: null, actionLabel: null, actionUrl: null,
        items: []
      }
    ];
}
