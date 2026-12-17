import { ApplicationConfig, provideAppInitializer, inject } from '@angular/core';
import { provideClientHydration, withHttpTransferCacheOptions } from '@angular/platform-browser';
import { UrlSerializer, provideRouter, withInMemoryScrolling } from '@angular/router';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { routes } from './app.routes';
import { LanguageService } from './core/language.service';
import { ContentService } from './core/content.service';
import { SiteUrlSerializer } from './core/site-url-serializer';
import { setSiteSlug, slugFromPath } from './core/site-context';
import { ThemeService } from './core/theme.service';

export const appConfig: ApplicationConfig = {
  providers: [
    // The prerendered HTML is already the page; hydration takes it over instead of throwing it away and painting again.
    // The API answers the build as well as the browser. Carrying those answers from the prerendered page into the
    // browser means the HTML a crawler and a first paint get is the page that stays, instead of being thrown away
    // and rebuilt from a second request that may not arrive.
    provideClientHydration(withHttpTransferCacheOptions({})),
    provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' })),
    provideHttpClient(withFetch()),
    { provide: UrlSerializer, useExisting: SiteUrlSerializer },
    provideAppInitializer(() => {
      // Before the first anonymous request: which workspace's site is this address asking for?
      if (typeof window !== 'undefined') setSiteSlug(slugFromPath(window.location.pathname));
      // Applied before the first paint on every route: the theme is the reader's choice, not something that depends
      // on which component happens to inject the service. A deep link into an admin screen has neither the header nor
      // the back office shell, and used to load with no theme attribute at all.
      if (typeof window !== 'undefined') inject(ThemeService);
      const language = inject(LanguageService);
      const content = inject(ContentService);
      // The reader's words first, then the page may be painted: the served HTML is the default language, and the
      // rule in src/index.html holds it back until this point. Content follows on its own, behind the page's own
      // skeleton, which is what the skeleton is for.
      // The page is held invisible until the reader's dictionary is in hand, so every way out of this has to lift
      // that hold: a reader whose language differs from the served document would otherwise be left with a blank
      // page because a fetch failed. A page in the wrong language is better than no page, and the words are already
      // in the document. The rejection is re-thrown so the failure is still a failure, and the four-second failsafe
      // in index.html covers the case where this code never runs at all.
      const reveal = (): void => {
        if (typeof window !== 'undefined') document.documentElement.removeAttribute('data-booting');
      };
      return language.initialise()
        .then(() => { reveal(); return content.load(); })
        .catch((error: unknown) => { reveal(); throw error; });
    })
  ]
};
