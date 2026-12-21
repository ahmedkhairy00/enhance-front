/**
 * The platform front page's own content, held in the front until the backend route exists.
 *
 * Two things live here and nowhere else, because both are changed by a person rather than by a developer:
 *
 *  - the three hero slides, which the console edits on /admin/platform/page like every other block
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
  /** A video for this slide instead of the photograph. The hero plays it muted, looping and without controls. */
  video?: string | null;
  /** The frame shown while a video loads, and where a browser refuses to play it. */
  poster?: string | null;
  /**
   * Whether the picture is licensed photography standing in for the product rather than a photograph of a unit.
   * The page carries its illustration note under the slider only while a slide says yes: the hero is now built on
   * the unit photographs the product itself holds, so the note that used to sit under every hero is a note about a
   * picture nobody is showing.
   */
  licensedPhoto?: boolean;
}

/**
 * The three slides. The pictures are the product's own unit photographs - the media a listing in this workspace
 * carries - rather than licensed architecture photography, so the page shows the thing it is selling and the
 * illustration note is not raised over it.
 */
export const PLATFORM_SLIDES: PlatformSlide[] = [
  {
    key: 'roof',
    image: 'assets/images/photos/property-1.jpg',
    titleKey: 'platform.b.slide1.title',
    bodyKey: 'platform.b.slide1.body',
    actionKey: 'platform.b.slide1.action',
    url: '/signup',
    isAnchor: false
  },
  {
    key: 'enquiry',
    image: 'assets/images/photos/property-2.jpg',
    titleKey: 'platform.b.slide2.title',
    bodyKey: 'platform.b.slide2.body',
    actionKey: 'platform.b.slide2.action',
    url: '#enquiries',
    isAnchor: true
  },
  {
    key: 'papers',
    image: 'assets/images/photos/property-3.jpg',
    titleKey: 'platform.b.slide3.title',
    bodyKey: 'platform.b.slide3.body',
    actionKey: 'platform.b.slide3.action',
    url: '#papers',
    isAnchor: true
  }
];


/** Seconds a slide holds before the next one. The admin screen will own this; the default is the same as the hero. */
export const PLATFORM_SLIDE_SECONDS = 7;
