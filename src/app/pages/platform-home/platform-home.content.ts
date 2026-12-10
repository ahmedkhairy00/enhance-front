/**
 * The platform front page's own content, held in the front until the backend route exists.
 *
 * Two things live here and nowhere else, because both are changed by a person rather than by a developer:
 *
 *  - the three hero slides, which the admin screen at /admin/platform/hero will edit once the API carries them
 *    (the same shape the workspace hero already saves: an image, a headline, a line and one call to action);
 *  - the price, which is one figure with one scope.
 *
 * The words are not here. Each slide names an i18n key, so every language the site ships carries the slide in
 * its own words and this file never holds a sentence in one language that the others cannot read.
 */

export interface PlatformSlide {
  /** Stable across edits: it is the track key, so the words re-run their animation when the slide changes. */
  key: string;
  image: string;
  titleKey: string;
  bodyKey: string;
  actionKey: string;
  /** Where the one call to action goes. A hash stays on this page; a path is a route. */
  url: string;
  isAnchor: boolean;
}

export const PLATFORM_SLIDES: PlatformSlide[] = [
  {
    key: 'desk',
    image: 'assets/images/hero-1.jpg',
    titleKey: 'platform.hero.desk.title',
    bodyKey: 'platform.hero.desk.body',
    actionKey: 'platform.hero.desk.action',
    url: '/signup',
    isAnchor: false
  },
  {
    key: 'enquiries',
    image: 'assets/images/hero-2.jpg',
    titleKey: 'platform.hero.enquiries.title',
    bodyKey: 'platform.hero.enquiries.body',
    actionKey: 'platform.hero.enquiries.action',
    url: '#desk',
    isAnchor: true
  },
  {
    key: 'price',
    image: 'assets/images/hero-3.jpg',
    titleKey: 'platform.hero.price.title',
    bodyKey: 'platform.hero.price.body',
    actionKey: 'platform.hero.price.action',
    url: '#pricing',
    isAnchor: true
  }
];

/**
 * THE PRICE. Change a number here and every sentence on the page follows, in all five languages. Nothing else
 * on the site repeats a figure: the card, the annual line and the scope all read from this object.
 *
 *   amount        the figure only, no separators and no currency word - it is formatted for the reader's language
 *   currencyKey   the word after the figure; its translation lives in the dictionary under platform.price.currency
 *   users, units  what one workspace covers, used in the sentence under the figure
 *   annual        the yearly figure, and how many months it is worth
 *   vatIncluded   false prints "excluding VAT", true prints "including VAT"
 *
 * NOT CONFIRMED. Ahmed asked for a market investigation and this is the researched number he was given:
 * 1,500 EGP a month for a workspace with 5 users and 250 units, 15,000 EGP a year framed as ten months for
 * twelve. He has not said yes to it yet, and `vatIncluded: false` is the ordinary business convention rather
 * than something he has confirmed. Both are one word from him.
 */
export const PLATFORM_PRICE = {
  amount: 1500,
  currencyKey: 'platform.price.currency',
  users: 5,
  units: 250,
  annual: 15000,
  annualMonths: 10,
  vatIncluded: false
};

/** Seconds a slide holds before the next one. The admin screen will own this; the default is the same as the hero. */
export const PLATFORM_SLIDE_SECONDS = 7;
