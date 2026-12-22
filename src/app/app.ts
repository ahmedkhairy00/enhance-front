import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd } from '@angular/router';
import { filter, map } from 'rxjs';
import { NxHeader } from './shared/nx-header/nx-header';
import { NxFooter } from './shared/nx-footer/nx-footer';
import { NxWhatsApp } from './shared/nx-whatsapp/nx-whatsapp';
import { siteSlug } from './core/site-context';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, NxHeader, NxFooter, NxWhatsApp],
  template: `
    @if (!isAdmin() && !isPlatformRoot()) { <nx-header [minimal]="isForm()" /> }
    <main><router-outlet /></main>
    @if (!isAdmin() && !isPlatformRoot()) { <nx-footer /> }
    <!-- The company's own line belongs to a workspace's site. The platform's own pages have no workspace, so they
         never get it: the front page stays email and contact form. -->
    @if (isTenantSite()) { <nx-whatsapp /> }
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
    // and it must not bring a customer site's header and footer back with it. The same holds for the fragment, and
    // it is not a corner case: every section link on the page is a fragment, so clicking one - #desk, #offer,
    // #limits - turned the address into /#desk and the workspace header came back above the landing one. Parse the
    // pathname and both suffixes drop out together.
    map(event => new URL(event.urlAfterRedirects, 'http://platform.invalid').pathname === '/' && siteSlug() === null)
    ),
    { initialValue: true }
  );
  /** A workspace's site, which is the only place a company's own WhatsApp line belongs. */
  readonly isTenantSite = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(() => siteSlug() !== null)
    ),
    { initialValue: siteSlug() !== null }
  );
  readonly isAdmin = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects.startsWith('/admin'))
    ),
    { initialValue: false }
  );
}
