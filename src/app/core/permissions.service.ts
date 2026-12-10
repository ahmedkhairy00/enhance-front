import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';

export interface ComponentState { key: string; label: string; group: string; description: string; visible: boolean; source: string }
export interface MyPermissions { role: string | null; components: ComponentState[] }

/** Which frontend components the signed in user is allowed to see. Resolved on the server. */
@Injectable({ providedIn: 'root' })
export class PermissionsService {
  private readonly api = inject(ApiService);
  readonly states = signal<Record<string, boolean>>({});
  readonly role = signal<string | null>(null);
  private loaded = false;

  async load(force = false): Promise<void> {
    if (this.loaded && !force) return;
    try {
      const result = await firstValueFrom(this.api.get<MyPermissions>('/api/permissions/me'));
      const map: Record<string, boolean> = {};
      for (const component of result.components) map[component.key] = component.visible;
      this.states.set(map);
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

  reset(): void {
    this.loaded = false;
    this.states.set({});
    this.role.set(null);
  }
}
