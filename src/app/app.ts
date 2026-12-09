import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd } from '@angular/router';
import { filter, map } from 'rxjs';
import { NxHeader } from './shared/nx-header/nx-header';
import { NxFooter } from './shared/nx-footer/nx-footer';
import { siteSlug } from './core/site-context';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, NxHeader, NxFooter],
  template: `
    @if (!isAdmin() && !isPlatformRoot()) { <nx-header [minimal]="isForm()" /> }
    <main><router-outlet /></main>
    @if (!isAdmin() && !isPlatformRoot()) { <nx-footer /> }
  `,
  styleUrl: './app.scss'
})
export class App {
  private readonly router = inject(Router);

  /** One form, one task: the register page gets the header without the menu or the second call to action. */
  readonly isForm = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects.startsWith('/signup'))
    ),
    { initialValue: false }
  );
  /** The platform's own front page carries its own header and footer: it is not a workspace site. */
  readonly isPlatformRoot = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      // The path decides it, not the whole address: a root carrying ?utm_source=... is still the platform's own page,
    // and it must not bring a customer site's header and footer back with it.
    map(event => event.urlAfterRedirects.split('?')[0] === '/' && siteSlug() === null)
    ),
    { initialValue: true }
  );
  readonly isAdmin = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects.startsWith('/admin'))
    ),
    { initialValue: false }
  );
}
