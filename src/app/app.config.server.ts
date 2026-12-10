import { ApplicationConfig, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering } from '@angular/platform-server';
import { appConfig } from './app.config';

/**
 * What the app gets when it runs on the server, at build time. Everything else is the same config the browser uses,
 * so the HTML the prerender writes is produced by the same components and the same content the visitor would get.
 */
export const config: ApplicationConfig = mergeApplicationConfig(appConfig, {
  providers: [provideServerRendering()]
});
