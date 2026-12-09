import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { Session, SessionUser } from './models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  readonly user = signal<SessionUser | null>(null);
  readonly token = signal<string | null>(localStorage.getItem('enhance.token'));
  readonly isAuthenticated = computed(() => !!this.token());
  readonly isAdmin = computed(() => this.user()?.roles.includes('Admin') ?? false);
  /** The workspace this session is in, for anything that needs to name it. Null when the server does not send one. */
  readonly workspace = computed(() => this.user()?.tenant ?? null);
  readonly workspaceName = computed(() => this.workspace()?.name?.trim() || null);

  async login(email: string, password: string): Promise<void> {
    const session = await firstValueFrom(this.api.post<Session>('/api/auth/login', { email, password }));
    localStorage.setItem('enhance.token', session.token);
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
    localStorage.removeItem('enhance.token');
    this.token.set(null);
    this.user.set(null);
  }
}
