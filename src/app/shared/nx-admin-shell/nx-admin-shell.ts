import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { RoleLabels } from '../../core/role-label';
import { PermissionsService } from '../../core/permissions.service';
import { canUsePlatformConsole } from '../../core/platform-access';
import { LanguageService } from '../../core/language.service';
import { ThemeService } from '../../core/theme.service';
import { NxBrand } from '../nx-brand/nx-brand';

interface NavItem { key: string; label: string; link: string; fragment?: string; route?: string; routes?: string[]; platformOnly?: boolean }
interface NavGroup { key: string; title: string; items: NavItem[] }

/**
 * The back office frame: one sidebar that stays put while the screens change inside it. Every section
 * here points at a screen or at a block of the back office page, so nothing that used to be reachable
 * is lost.
 */
@Component({
  selector: 'nx-admin-shell',
  imports: [RouterOutlet, RouterLink, NxBrand],
  template: `
    <div class="shell" [class.shell--open]="open()">
      <aside class="rail" id="admin-nav">
        <div class="rail__brand">
          <nx-brand [size]="24" />
          <p class="rail__label">{{ t('admin.navBackOffice', 'Back office') }}</p>
        </div>
        <nav class="rail__nav" [attr.aria-label]="t('admin.navLabel', 'Back office sections')">
          @for (group of groups(); track group.key) {
            <div class="rail__group">
              <p class="rail__title">{{ t(group.key, group.title) }}</p>
              <ul class="rail__list">
                @for (item of group.items; track item.key) {
                  <li>
                    <a class="rail__link" [class.is-active]="isActive(item)" [routerLink]="item.link"
                       [fragment]="item.fragment" (click)="openItem(item, $event)">{{ t(item.key, item.label) }}</a>
                  </li>
                }
              </ul>
            </div>
          }
        </nav>
        <div class="rail__foot">
          <p class="rail__user">{{ auth.user()?.fullName }}</p>
          <p class="rail__role">{{ roleLabels.workspaceText(auth.user()?.roles, auth.user()?.roleLabels) }}</p>
          <a class="rail__signout rail__account" routerLink="/admin/account" (click)="close()">{{ t('admin.account', 'Your password') }}</a>
          <button class="rail__signout" type="button" (click)="logout()">{{ t('admin.signOut', 'Sign out') }}</button>
        </div>
      </aside>
      @if (open()) { <button class="scrim" type="button" (click)="close()" [attr.aria-label]="t('admin.closeMenu', 'Close the menu')"></button> }
      <div class="shell__main">
        <header class="bar">
          <button class="bar__menu" type="button" [attr.aria-expanded]="open()" aria-controls="admin-nav"
                  [attr.aria-label]="t('admin.menu', 'Sections')" (click)="toggle()">
            <span class="bar__lines" aria-hidden="true"></span>
            <span class="bar__menuText">{{ t('admin.menu', 'Sections') }}</span>
          </button>
          <p class="bar__crumb">{{ t('admin.navBackOffice', 'Back office') }}</p>
          @if (auth.workspaceName(); as name) {
            <p class="bar__workspace">
              <span class="bar__workspaceName">{{ name }}</span>
              @if (auth.workspace()?.slug; as slug) {
                <a class="bar__site" [href]="'/s/' + slug" target="_blank" rel="noopener">{{ t('admin.openSite', 'Open the site') }}</a>
              }
            </p>
          }
          <label class="sr-only" for="admin-language">{{ t('nav.language', 'Language') }}</label>
          <select id="admin-language" class="bar__lang" [value]="language.current()" (change)="changeLanguage($event)">
            @for (option of language.languages(); track option.code) {
              <option [value]="option.code" [selected]="option.code === language.current()">{{ option.nativeName || option.name }}</option>
            }
          </select>
          <button class="bar__theme" type="button" (click)="theme.toggle()" [attr.aria-pressed]="theme.theme() === 'light'">
            {{ t('admin.themeLight', 'Light theme') }}
          </button>
        </header>
        <main class="shell__content" id="admin-content"><router-outlet /></main>
      </div>
    </div>
  `,
  styleUrl: './nx-admin-shell.scss'
})
export class NxAdminShell {
  private readonly router = inject(Router);
  readonly language = inject(LanguageService);
  readonly theme = inject(ThemeService);
  readonly auth = inject(AuthService);
  private readonly permissions = inject(PermissionsService);

  /** The label the API sent for a role, so the line under the name never prints an internal identifier. */
  readonly roleLabels = inject(RoleLabels);

  readonly open = signal(false);
  private readonly path = signal('');
  private readonly fragment = signal('');

  constructor() {
    // The frame is the first thing every admin screen shows, and both the nav and the signed-in line under it read
    // the session: without this the user is only restored by whichever page happens to ask for it, so the console
    // entry and the name stayed empty until that page had been visited.
    // The nav asks the permission components whether the console belongs here, so they are read with the frame -
    // after the session is back, or the read comes back empty and every gated entry disappears. A session that
    // cannot be read back is over: the frame goes to the sign-in page rather than standing over an empty console.
    void (async () => {
      if (this.auth.token() && !this.auth.user() && !(await this.auth.restore())) {
        await this.router.navigateByUrl('/admin/login');
        return;
      }
      await this.permissions.load(true);
    })();
    this.readUrl(this.router.url);
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => {
        this.readUrl(this.router.url);
        // A session that ends while the console is open - signed out in another tab, or a token the API no longer
        // accepts - must not leave the frame standing over a page whose every call comes back 401. The route guard
        // answers for arriving; this answers for staying.
        if (!this.auth.token()) { void this.router.navigateByUrl('/admin/login'); return; }
        // A grant or a revoke reaches the person who holds it on their next move, not only after a full reload.
        void this.permissions.load(true);
      });
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /**
   * The console and the public site read one stored language, so this writes the same preference the site's own
   * picker writes. It applies on the spot: the strings, the document language and its direction all come from the
   * service, so no reload is needed and the two can never disagree.
   */
  changeLanguage(event: Event): void {
    const code = (event.target as HTMLSelectElement).value;
    if (!code || code === this.language.current()) return;
    void this.language.use(code);
  }

  private readonly baseGroups: NavGroup[] = [
    {
      key: 'nav.overview', title: 'Overview',
      items: [{ key: 'nav.dashboard', label: 'Dashboard', link: '/admin/dashboard', route: '/api/admin/overview' }]
    },
    {
      key: 'nav.backOfficeGroup', title: 'Back office',
      items: [
        { key: 'nav.enquiries', label: 'Enquiries', link: '/admin/backoffice', fragment: 'leads', route: '/api/admin/leads' },
        { key: 'nav.appointments', label: 'Calendar', link: '/admin/appointments', route: '/api/admin/appointments' },
        { key: 'nav.campaigns', label: 'Campaigns', link: '/admin/campaigns', route: '/api/admin/campaigns' },
        { key: 'nav.reportSchedule', label: 'Scheduled reports', link: '/admin/reports', route: '/api/admin/reports/schedule' },
        { key: 'nav.people', label: 'People', link: '/admin/backoffice', fragment: 'people', route: '/api/admin/users' },
        { key: 'nav.teams', label: 'Teams', link: '/admin/teams', route: '/api/admin/teams' },
        { key: 'nav.properties', label: 'Properties', link: '/admin/properties', route: '/api/admin/properties' },
        { key: 'nav.contracts', label: 'Contracts', link: '/admin/contracts', route: '/api/admin/contracts' },
        { key: 'nav.projects', label: 'Projects', link: '/admin/backoffice', fragment: 'projects', route: '/api/admin/projects' },
        { key: 'nav.translations', label: 'Translations', link: '/admin/backoffice', fragment: 'translations', route: '/api/admin/content/translations' },
        { key: 'nav.pageText', label: 'Page text', link: '/admin/backoffice', fragment: 'content', route: '/api/admin/content/pages' },
        { key: 'nav.media', label: 'Media', link: '/admin/backoffice', fragment: 'media', route: '/api/admin/media' },
        { key: 'nav.privileges', label: 'Privileges', link: '/admin/backoffice', fragment: 'privileges', route: '/api/admin/permissions' },
        { key: 'nav.plan', label: 'Plan', link: '/admin/backoffice', fragment: 'plan', route: '/api/billing/subscription' },
        { key: 'nav.reports', label: 'Reports', link: '/admin/backoffice', fragment: 'reports', routes: ['/api/admin/reports', '/api/admin/reports/mine'] }
      ]
    },
    {
      key: 'nav.siteGroup', title: 'Site',
      items: [
        { key: 'nav.hero', label: 'Hero', link: '/admin/hero', route: '/api/admin/content/hero' },
        { key: 'nav.settings', label: 'Site details', link: '/admin/settings', route: '/api/admin/content/settings' },
        { key: 'nav.menuAdmin', label: 'Menu', link: '/admin/menu', route: '/api/admin/content/nav' },
        { key: 'nav.strings', label: 'Interface text', link: '/admin/strings', route: '/api/admin/content/translations' }
      ]
    },
    {
      key: 'nav.workspaceGroup', title: 'Workspace',
      items: [
        { key: 'nav.workspaces', label: 'Workspaces', link: '/admin/companies', route: '/api/admin/tenants', platformOnly: true },
        { key: 'nav.deleted', label: 'Deleted records', link: '/admin/deleted', route: '/api/admin/deleted' }
      ]
    }
  ];

  /** The console is offered on its permission component; the route asks the same question before it opens. */
  readonly groups = computed<NavGroup[]>(() => {
    // Every entry reads the route it opens: the API resolves that route's role policy and its component together and
    // answers allowed or not, so the sidebar cannot offer a section the screen behind it will refuse. An entry with no
    // route of its own is one the server has nothing to gate yet.
    const groups = this.baseGroups.map(group => ({
      ...group,
      items: group.items.filter(item => {
        // A screen only the platform operator may open is offered only to them: a tenant admin who can read the route
        // was still being sent to a page that redirects, which reads as a dead item rather than as a permission.
        if (item.platformOnly && !canUsePlatformConsole(this.permissions.states())) return false;
        const paths = item.routes ?? (item.route ? [item.route] : []);
        return paths.length === 0 || paths.some(path => this.permissions.can('GET', path));
      })
    })).filter(group => group.items.length > 0);
    if (!canUsePlatformConsole(this.permissions.states())) return groups;
    return [...groups, {
      key: 'nav.platformGroup', title: 'Platform',
      items: [
        { key: 'nav.platformConsole', label: 'Platform console', link: '/admin/platform' },
        { key: 'nav.platformPage', label: 'Front page', link: '/admin/platform/page' }
      ]
    }];
  });

  /**
   * Opening a section. A section on the back office page is drawn only once its own data has arrived, so at the moment
   * of the click there is often nothing with that id yet and the browser scrolls nowhere - which is why the sidebar
   * looked like a set of dead links. So the page is opened first and the section is looked for after it appears.
   */
  openItem(item: NavItem, event: Event): void {
    this.close();
    if (!item.fragment) return;
    event.preventDefault();
    void this.router.navigate([item.link], { fragment: item.fragment }).then(() => this.reveal(item.fragment as string));
  }

  private reveal(id: string, tries = 0): void {
    const target = typeof document === 'undefined' ? null : document.getElementById(id);
    if (target) { target.scrollIntoView({ block: 'start' }); return; }
    if (tries >= 25) return;                     // about two and a half seconds, then the page simply stays put
    setTimeout(() => this.reveal(id, tries + 1), 100);
  }

  toggle(): void { this.open.update(v => !v); }
  close(): void { this.open.set(false); }

  isActive(item: NavItem): boolean {
    if (item.fragment) return this.path() === item.link && this.fragment() === item.fragment;
    return this.path() === item.link || (item.link !== '/admin/dashboard' && this.path().startsWith(item.link + '/'));
  }

  async logout(): Promise<void> {
    this.auth.logout();
    await this.router.navigateByUrl('/admin/login');
  }

  private readUrl(url: string): void {
    const [path, fragment = ''] = url.split('#');
    this.path.set(path.split('?')[0]);
    this.fragment.set(fragment);
  }
}
