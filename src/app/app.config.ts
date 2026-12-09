import { ApplicationConfig, provideAppInitializer, inject } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { routes } from './app.routes';
import { LanguageService } from './core/language.service';
import { ContentService } from './core/content.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' })),
    provideHttpClient(withFetch()),
    provideAppInitializer(() => {
      const language = inject(LanguageService);
      const content = inject(ContentService);
      return language.initialise().then(() => content.load());
    })
  ]
};
