import { BootstrapContext, bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { config } from './app/app.config.server';

/**
 * The build-time entry. Prerendering the public pages runs the app here, with no browser and no API, and the
 * BootstrapContext is what lets Angular start it outside a browser platform.
 */
export default (context: BootstrapContext) => bootstrapApplication(App, config, context);
