import { Component, computed, inject } from '@angular/core';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';

/**
 * The workspace's own WhatsApp line, floating over its public site.
 *
 * The number is the company's own, typed on the workspace settings screen - never a number the platform supplies,
 * because the enquiry belongs to the company that owns the site. A workspace that has not set one gets nothing at
 * all: not a disabled button and not a hidden one, because a button that opens an empty chat is worse than no button.
 */
@Component({
  selector: 'nx-whatsapp',
  template: `
    @if (link()) {
      <a class="wa" [href]="link()" target="_blank" rel="noopener noreferrer"
        [attr.aria-label]="label()" [attr.title]="label()">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M12.04 2c-5.46 0-9.9 4.44-9.9 9.9 0 1.75.46 3.45 1.32 4.95L2 22l5.3-1.39a9.86 9.86 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.44 9.9-9.9 0-2.64-1.03-5.13-2.9-7A9.82 9.82 0 0 0 12.04 2Zm0 18.02h-.01a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-3.11.82.83-3.04-.2-.31a8.18 8.18 0 0 1-1.26-4.37c0-4.54 3.7-8.23 8.24-8.23 2.2 0 4.26.86 5.82 2.41a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.22-8.24 8.22Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.79.97-.14.16-.29.18-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.42-.14 0-.31-.02-.47-.02-.16 0-.43.06-.65.31-.23.24-.86.84-.86 2.05 0 1.21.88 2.38 1 2.54.12.17 1.72 2.63 4.18 3.69.58.25 1.04.4 1.4.51.59.19 1.12.16 1.54.1.47-.07 1.47-.6 1.68-1.18.21-.58.21-1.08.14-1.18-.06-.11-.22-.17-.47-.29Z"/>
        </svg>
      </a>
    }
  `,
  styleUrl: './nx-whatsapp.scss'
})
export class NxWhatsApp {
  private readonly content = inject(ContentService);
  private readonly language = inject(LanguageService);

  readonly label = computed(() => this.language.t('whatsapp.label', 'Chat with us on WhatsApp'));

  /**
   * Digits only, so a number typed the way people write numbers - with a plus, spaces or dashes - still opens the
   * chat. A value with nothing dialable in it, or with an impossible count of digits, opens nothing at all.
   */
  readonly link = computed(() => {
    const digits = (this.content.settings('contact.whatsapp') ?? '').replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) return '';
    return `https://wa.me/${digits}`;
  });
}
