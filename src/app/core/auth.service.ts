import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { Session, SessionUser } from './models';
import { readStored, removeStored, writeStored } from './browser';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  readonly user = signal<SessionUser | null>(null);
  readonly token = signal<string | null>(readStored('enhance.token'));
  readonly isAuthenticated = computed(() => !!this.token());
  readonly isAdmin = computed(() => this.user()?.roles.includes('Admin') ?? false);
  /** The workspace this session is in, for anything that needs to name it. Null when the server does not send one. */
  readonly workspace = computed(() => this.user()?.tenant ?? null);
  readonly workspaceName = computed(() => this.workspace()?.name?.trim() || null);

  /**
   * Opens a session. A visitor who has just registered belongs to a workspace this build was not made for, so the
   * workspace can be named for this sign-in; every later request then carries it too.
   *
   * If the named workspace refuses the credentials, the name is dropped and the sign-in is tried once more against
   * the address this build belongs to, so a browser that last held someone else's workspace is not a dead end.
   */
  /**
   * Signing in.
   *
   * The request names no workspace unless the caller hands one in (a sign-up that has just made a workspace, or a
   * visitor on /s/<slug>), because the server resolves the workspace from the account itself. That matters more than
   * it looks: a stored workspace left over from an earlier sign-in, or one with a letter wrong in it, used to be sent
   * on this request, and the server then looked for the person inside a workspace they are not in and answered as if
   * the password were wrong. The person was told their password did not match while typing the right one.
   */
  async login(email: string, password: string, tenantSlug?: string | null): Promise<void> {
    const previous = this.api.getSessionTenant();
    let session: Session;
    if (tenantSlug) {
      this.api.setSessionTenant(tenantSlug);
      try {
        session = await firstValueFrom(this.api.post<Session>('/api/auth/login', { email, password }));
      } catch (error) {
        this.api.setSessionTenant(previous);
        throw error;
      }
    } else {
      // Nothing is named: the account decides, and whatever is stored is not trusted to decide for it.
      session = await firstValueFrom(this.api.postWithoutTenant<Session>('/api/auth/login', { email, password }));
    }
    // The answer names the workspace the credentials belong to, and that is the one the session is pinned to.
    this.api.setSessionTenant(session.user?.tenant?.slug ?? previous);
    writeStored('enhance.token', session.token);
    this.token.set(session.token);
    this.user.set(session.user);
  }

  async restore(): Promise<void> {
    if (!this.token()) return;
    try {
      this.user.set(await firstValueFrom(this.api.get<SessionUser>('/api/auth/me')));
    } catch {
      this.logout();
    }
  }

  logout(): void {
    removeStored('enhance.token');
    this.api.setSessionTenant(null);
    this.token.set(null);
    this.user.set(null);
  }
}
