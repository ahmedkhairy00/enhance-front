import { ApplicationConfig, provideAppInitializer, inject } from '@angular/core';
import { UrlSerializer, provideRouter, withInMemoryScrolling } from '@angular/router';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { routes } from './app.routes';
import { LanguageService } from './core/language.service';
import { ContentService } from './core/content.service';
import { SiteUrlSerializer } from './core/site-url-serializer';
import { setSiteSlug, slugFromPath } from './core/site-context';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' })),
    provideHttpClient(withFetch()),
    { provide: UrlSerializer, useExisting: SiteUrlSerializer },
    provideAppInitializer(() => {
      // Before the first anonymous request: which workspace's site is this address asking for?
      if (typeof window !== 'undefined') setSiteSlug(slugFromPath(window.location.pathname));
      const language = inject(LanguageService);
      const content = inject(ContentService);
      return language.initialise().then(() => content.load());
    })
  ]
};
