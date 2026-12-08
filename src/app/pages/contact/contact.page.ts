import { Component, OnInit, computed, inject } from '@angular/core';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';
import { Section } from '../../core/models';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { LeadForm } from '../../shared/lead-form/lead-form';

@Component({
  selector: 'app-contact',
  imports: [NxSection, NxEyebrow, LeadForm],
  template: `
    <nx-section surface="dark">
      <div class="contact">
        <div>
          <nx-eyebrow [text]="section()?.eyebrow || ''" />
          <h1 class="type-display">{{ section()?.title }}</h1>
          <p class="type-body-lg muted-on-dark">{{ section()?.subtitle }}</p>
          <dl class="details">
            <div><dt>{{ t('contact.email', 'Email') }}</dt><dd>{{ content.settings('contact.email') }}</dd></div>
            <div><dt>{{ t('contact.phone', 'Phone') }}</dt><dd>{{ content.settings('contact.phone') }}</dd></div>
            <div><dt>{{ t('contact.address', 'Address') }}</dt><dd>{{ content.settings('contact.address') }}</dd></div>
            <div><dt>{{ t('contact.hours', 'Hours') }}</dt><dd>{{ content.settings('contact.hours') }}</dd></div>
          </dl>
        </div>
        <app-lead-form />
      </div>
    </nx-section>
  `,
  styleUrl: './contact.page.scss'
})
export class ContactPage implements OnInit {
  readonly content = inject(ContentService);
  private readonly language = inject(LanguageService);
  readonly section = computed<Section | null>(() =>
    this.content.page('home')?.sections.find(s => s.kind === 'contact') ?? null);

  async ngOnInit(): Promise<void> {
    if (!this.content.site()) await this.content.load();
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }
}
