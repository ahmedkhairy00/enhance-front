import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { Session, SessionUser } from './models';
import { readStored, removeStored, writeStored } from './browser';

/** Why a session ended, for the page that has to explain it. */
export type SessionEnd = 'ended' | 'workspace';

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
   * Why the session ended, when it ended without the person asking. The sign-in page reads it once and clears it, so
   * the sentence appears where the person arrives rather than on the screen they were thrown off.
   */
  readonly endedReason = signal<SessionEnd | null>(null);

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
    this.endedReason.set(null);
    // Whatever session this browser was holding is over the moment somebody signs in again: leaving it in place let
    // an expired token ride along on the sign-in request, and it also left a failed attempt looking signed in.
    removeStored('enhance.token');
    this.token.set(null);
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

  /**
   * Reads the session back from the API, and answers whether the person is still signed in.
   *
   * The request names no workspace: the token already says which one this session is for, and naming another is
   * exactly the request the API refuses. That makes this read the honest test of the two things that can be wrong
   * with a stored session, and they are not the same thing to the person. A session that is simply over, and a
   * browser pointed at a workspace other than the one this sign-in belongs to, used to look identical: the console
   * stayed up and the dashboard said this workspace had not given their role the figures, blaming the person's own
   * workspace for something it did not do.
   */
  async restore(): Promise<boolean> {
    if (!this.token()) return false;
    try {
      const user = await firstValueFrom(this.api.getWithoutTenant<SessionUser>('/api/auth/me'));
      const asked = this.api.getSessionTenant();
      const belongs = user.tenant?.slug ?? null;
      if (asked && belongs && asked !== belongs) {
        this.logout();
        this.endedReason.set('workspace');
        return false;
      }
      this.user.set(user);
      // The answer is the truth about where this session lives, so the browser is pinned back to it.
      if (belongs) this.api.setSessionTenant(belongs);
      return true;
    } catch {
      this.logout();
      this.endedReason.set('ended');
      return false;
    }
  }

  logout(): void {
    removeStored('enhance.token');
    this.api.setSessionTenant(null);
    this.token.set(null);
    this.user.set(null);
    this.endedReason.set(null);
  }
}
