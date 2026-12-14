import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { RoleLabels } from '../../core/role-label';
import { LanguageService } from '../../core/language.service';
import { PermissionsService } from '../../core/permissions.service';
import { NxBrand } from '../nx-brand/nx-brand';

interface OperatorItem { key: string; label: string; link: string }
interface OperatorGroup { key: string; title: string; items: OperatorItem[] }

/**
 * The platform operator's frame.
 *
 * This is a second frame, not a variant of the workspace console. The two people using them do different jobs: an
 * owner runs a brokerage and lives in his console all day, an operator watches a platform and visits it. Sharing one
 * frame meant the operator's sidebar carried twenty brokerage screens he has no use for, under the same serif
 * headings, at the same density, in the same colours - which is why the two consoles could not be told apart.
 *
 * What is shared is the token layer (colours, type families, spacing) and the form primitives; what is not shared is
 * the frame itself, the navigation, the table and the way figures are drawn. The rail is narrower, the rows are
 * half the height, nothing in here is set in the display serif, and there is one theme rather than a toggle.
 */
@Component({
  selector: 'nx-operator-shell',
  imports: [RouterOutlet, RouterLink, NxBrand],
  template: `
    <div class="op-shell">
      <aside class="op-rail">
        <div class="op-rail__brand">
          <nx-brand [size]="20" />
          <p class="op-rail__product">{{ t('op.product', 'Platform') }}</p>
        </div>

        <nav class="op-rail__nav" [attr.aria-label]="t('op.navLabel', 'Platform sections')">
          @for (group of groups; track group.key) {
            <div class="op-rail__group">
              <p class="op-rail__title">{{ t(group.key, group.title) }}</p>
              <ul class="op-rail__list">
                @for (item of group.items; track item.link) {
                  <li>
                    <a class="op-rail__link" [class.is-active]="isActive(item)" [routerLink]="item.link">{{ t(item.key, item.label) }}</a>
                  </li>
                }
              </ul>
            </div>
          }
        </nav>

        <div class="op-rail__foot">
          <p class="op-rail__user">{{ auth.user()?.fullName }}</p>
          <p class="op-rail__role">{{ roleLabels.workspaceText(auth.user()?.roles, auth.user()?.roleLabels) }}</p>
          <button class="op-rail__signout" type="button" (click)="logout()">{{ t('op.signOut', 'Sign out') }}</button>
        </div>
      </aside>

      <div class="op-main">
        <header class="op-top">
          <p class="op-top__where">{{ t('op.consoleName', 'Platform console') }}</p>
          <div class="op-top__end">
            <label class="sr-only" for="op-language">{{ t('nav.language', 'Language') }}</label>
            <select id="op-language" class="op-top__lang" [value]="language.current()" (change)="changeLanguage($event)">
              @for (option of language.languages(); track option.code) {
                <option [value]="option.code" [selected]="option.code === language.current()">{{ option.nativeName || option.name }}</option>
              }
            </select>
            <a class="op-top__site" href="/" target="_blank" rel="noopener">{{ t('op.openSite', 'Open the site') }}</a>
          </div>
        </header>
        <main class="op-content" id="operator-content"><router-outlet /></main>
      </div>
    </div>
  `,
  styleUrl: './nx-operator-shell.scss'
})
export class NxOperatorShell {
  private readonly router = inject(Router);
  readonly language = inject(LanguageService);
  readonly auth = inject(AuthService);
  readonly roleLabels = inject(RoleLabels);
  private readonly permissions = inject(PermissionsService);

  private readonly path = signal('');

  /**
   * Three screens, because three screens exist. The workspace door, the platform's own people list, the licence
   * register and an audit view are not built yet and are not advertised here: a rail full of dead entries is worse
   * than a short rail.
   */
  readonly groups: OperatorGroup[] = [
    {
      key: 'op.groupPlatform', title: 'Platform',
      items: [
        { key: 'op.overview', label: 'Overview', link: '/admin/platform' },
        { key: 'op.workspaces', label: 'Workspaces', link: '/admin/companies' },
        { key: 'op.frontPage', label: 'Front page', link: '/admin/platform/page' }
      ]
    }
  ];

  constructor() {
    // The frame is the first thing the operator sees, and the name under it comes from the session: read it back
    // here so the foot is never blank, and send a session that cannot be read back to the sign-in page.
    void (async () => {
      if (this.auth.token() && !this.auth.user() && !(await this.auth.restore())) {
        await this.router.navigateByUrl('/admin/login');
        return;
      }
      await this.permissions.load(true);
    })();
    this.path.set(this.pathOf(this.router.url));
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => {
        this.path.set(this.pathOf(this.router.url));
        void this.permissions.load(true);
      });
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  changeLanguage(event: Event): void {
    const code = (event.target as HTMLSelectElement).value;
    if (!code || code === this.language.current()) return;
    void this.language.use(code);
  }

  isActive(item: OperatorItem): boolean {
    const path = this.path();
    return path === item.link || path.startsWith(item.link + '/');
  }

  async logout(): Promise<void> {
    this.auth.logout();
    await this.router.navigateByUrl('/admin/login');
  }

  private pathOf(url: string): string { return url.split('#')[0].split('?')[0]; }
}
