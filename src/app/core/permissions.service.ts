import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';

export interface ComponentState { key: string; label: string; group: string; description: string; visible: boolean; source: string }
export interface MyPermissions { role: string | null; components: ComponentState[]; routes?: RouteCapability[] }
/** One route the API serves, with the server's own answer for this person: policy and component already resolved. */
export interface RouteCapability { method: string; path: string; policy?: string | null; component?: string | null; allowed: boolean; because?: string }

/** Which frontend components the signed in user is allowed to see. Resolved on the server. */
@Injectable({ providedIn: 'root' })
export class PermissionsService {
  private readonly api = inject(ApiService);
  readonly states = signal<Record<string, boolean>>({});
  readonly routes = signal<RouteCapability[]>([]);
  readonly role = signal<string | null>(null);
  private loaded = false;

  async load(force = false): Promise<void> {
    if (this.loaded && !force) return;
    try {
      const result = await firstValueFrom(this.api.get<MyPermissions>('/api/permissions/me'));
      const map: Record<string, boolean> = {};
      for (const component of result.components) map[component.key] = component.visible;
      this.states.set(map);
      this.routes.set(result.routes ?? []);
      this.role.set(result.role);
      this.loaded = true;
    } catch {
      this.states.set({});
    }
  }

  /**
   * A component is allowed only when the answer says so. A key the answer does not carry, or a question asked before
   * the answer has arrived, is not a yes - the same rule platform-access.ts applies. Failing open here let a Manager
   * without the grant keep the Properties link, because the first read raced the session restore and came back empty.
   */
  visible(key: string): boolean {
    return this.states()[key] === true;
  }

  /**
   * Whether this person may reach a route, answered by the server: it resolves the route's role policy and its
   * component together, so the navigation asks the same question the route will ask instead of keeping its own
   * copy of who may see what. A route the answer does not carry, or an answer that has not arrived, is not a yes.
   */
  can(method: string, path: string): boolean {
    const route = this.routes().find(r => r.method.toUpperCase() === method.toUpperCase() && r.path === path);
    return route?.allowed === true;
  }

  reset(): void {
    this.loaded = false;
    this.states.set({});
    this.routes.set([]);
    this.role.set(null);
  }
}
