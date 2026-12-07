import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd } from '@angular/router';
import { filter, map } from 'rxjs';
import { NxHeader } from './shared/nx-header/nx-header';
import { NxFooter } from './shared/nx-footer/nx-footer';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, NxHeader, NxFooter],
  template: `
    @if (!isAdmin()) { <nx-header /> }
    <main><router-outlet /></main>
    @if (!isAdmin()) { <nx-footer /> }
  `,
  styleUrl: './app.scss'
})
export class App {
  private readonly router = inject(Router);
  readonly isAdmin = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects.startsWith('/admin'))
    ),
    { initialValue: false }
  );
}
