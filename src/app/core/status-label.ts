import { Injectable, inject } from '@angular/core';
import { LanguageService } from './language.service';

/**
 * A state as a person reads it.
 *
 * The API sends a state as the value it stores - `selling`, `completed`, `comingSoon` - and that value is an internal
 * name, not a word in anybody's language. A screen that prints it straight reads as English on the Arabic page, which
 * is how "SHEIKH ZAYED · COMPLETED" ended up above an otherwise Arabic project. The dictionary carries the words, one
 * key per state, and a state the dictionary has never heard of is shown with its first letter raised rather than
 * dropped, so a new one added on the server is still legible until the words catch up.
 */
@Injectable({ providedIn: 'root' })
export class StatusLabels {
  private readonly language = inject(LanguageService);

  /** A project's state: coming soon, selling, or completed. */
  project(value: string | null | undefined): string {
    if (!value) return '';
    const known = this.language.t(`project.status.${value}`, '');
    if (known) return known;
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
}
