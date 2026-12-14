import { Injectable, inject } from '@angular/core';
import { LanguageService } from './language.service';

/**
 * The name of a role as a person reads it.
 *
 * The API sends a label beside every role identifier, in the same order, and that label is what a screen prints:
 * an identifier is an internal name, and one of them is no longer what the product calls that role. The dictionary
 * carries the same names for the case where no label arrives, and the identifier stands in only when neither does,
 * so a screen is never blank and never invents a name for a role it does not know.
 */
/** Roles that belong to the platform itself rather than to a workspace. */
const PLATFORM_ROLES = ['PlatformOwner', 'SuperAdmin'];

@Injectable({ providedIn: 'root' })
export class RoleLabels {
  private readonly language = inject(LanguageService);

  /** One person's roles, joined for a line that shows them together. */
  text(roles: string[] | null | undefined, labels: string[] | null | undefined): string {
    if (!roles?.length) return '';
    return roles.map((role, index) => this.one(role, labels?.[index])).join(', ');
  }

  /**
   * A workspace's own roles, without the platform's. Owning the platform itself is a fact about the platform, not a
   * job in this brokerage: a workspace's People screen listing its admin as "Admin, SuperAdmin" says a person here
   * holds a role nobody in the workspace can grant, and the platform console is where that fact belongs.
   */
  workspaceText(roles: string[] | null | undefined, labels: string[] | null | undefined): string {
    const list = roles ?? [];
    const keptRoles = list.filter(role => !PLATFORM_ROLES.includes(role));
    const keptLabels = (labels ?? []).filter((_, index) => !PLATFORM_ROLES.includes(list[index]));
    return this.text(keptRoles, keptLabels);
  }

  /**
   * One role, in the order a person should read it: the name the product gives that role in their language, then
   * the label the API sent (so a role the dictionary has never heard of still reads as a name), then the
   * identifier, which is an internal name and should never reach a screen while anything else exists.
   */
  one(role: string, label?: string | null): string {
    const known = this.language.t(`role.${role}`, '');
    if (known) return known;
    if (label) return label;
    return role;
  }
}
