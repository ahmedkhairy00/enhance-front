import { Component, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { inject } from '@angular/core';
import { Media } from '../../core/models';
import { UploadService } from '../../core/upload.service';
import { LanguageService } from '../../core/language.service';
import { describeApiError } from '../../core/api-error';
import { NxButton } from '../nx-button/nx-button';

/** What the caller gets back: the media row the API wrote, and the address to put in a field. */
export interface MediaUploadResult { media: Media; url: string }

/**
 * One uploader for the whole product: pick a file from this device, see it, fix it, then send it.
 *
 * The editing is the point. Whatever the camera produced, the person decides what goes up: rotate it upright, crop to
 * the shape the slot needs, and shrink it so a phone photograph does not travel at full size. The file that leaves the
 * browser is the one they approved, and it goes through the same upload service the media library uses, so it lands in
 * the workspace's library and can be picked again next time.
 */
@Component({
  selector: 'nx-media-upload',
  imports: [NxButton],
  template: `
    <label class="pick">
      <input class="sr-only" type="file" [attr.accept]="accept()" [multiple]="multiple()" [disabled]="busy()" (change)="chosen($event)" />
      <span>{{ busy() ? working() : label() }}</span>
    </label>
    @if (error()) { <p class="upload__error" role="alert">{{ error() }}</p> }

    @if (editing(); as edit) {
      <div class="editor" role="dialog" aria-modal="true" [attr.aria-label]="t('upload.edit', 'Adjust the picture')"
           (keydown.escape)="cancel()">
        <div class="editor__panel" #editorPanel tabindex="-1">
          <div class="editor__head">
            <h2 class="editor__title">{{ t('upload.edit', 'Adjust the picture') }}</h2>
            <button class="editor__close" type="button" (click)="cancel()" [attr.aria-label]="t('upload.cancel', 'Cancel')">
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <p class="editor__hint">{{ t('upload.hint', 'Drag on the picture to choose the part to keep. Leave it alone to keep all of it.') }}</p>
          <div class="editor__stage" #stage>
            <canvas #canvas (pointerdown)="startCrop($event)" (pointermove)="moveCrop($event)" (pointerup)="endCrop()"
                    (pointerleave)="endCrop()"></canvas>
          </div>
          <div class="editor__row">
            <nx-button variant="outline" (pressed)="rotate(-90)">{{ t('upload.left', 'Turn left') }}</nx-button>
            <nx-button variant="outline" (pressed)="rotate(90)">{{ t('upload.right', 'Turn right') }}</nx-button>
            <label class="editor__size">
              <span>{{ t('upload.longest', 'Longest edge') }}</span>
              <select [value]="maxEdge()" (change)="maxEdge.set(+$any($event.target).value)">
                @for (edge of edges; track edge) { <option [value]="edge">{{ edge }} px</option> }
              </select>
            </label>
            <span class="editor__read">{{ cropLabel() }}</span>
          </div>
          <div class="editor__row editor__row--end">
            <nx-button variant="outline" (pressed)="cancel()">{{ t('upload.cancel', 'Cancel') }}</nx-button>
            <nx-button (pressed)="apply()">{{ t('upload.send', 'Upload this') }}</nx-button>
          </div>
        </div>
      </div>
    }
  `,
  styleUrl: './nx-media-upload.scss'
})
export class NxMediaUpload {
  private readonly uploader = inject(UploadService);
  private readonly language = inject(LanguageService);

  readonly label = input('Upload from this device');
  readonly accept = input('image/*');
  readonly maxEdge = signal(1600);
  readonly edges = [800, 1200, 1600, 2000, 2400];
  /** The address the API answered with, so the caller can fill its own field with it. */
  readonly uploaded = output<MediaUploadResult>();
  /**
   * The picture the person approved, for a route that takes a file itself rather than going through the media
   * library - a profile photo, which is stored against the person and not against a unit or a project. With
   * directUpload off nothing is sent from here: the caller owns the upload and its own saving state.
   */
  readonly picked = output<File>();
  readonly directUpload = input(true);
  /**
   * Several files at once, for the media library, where a project's photographs arrive in a batch. A batch is sent as
   * it is: cropping twelve photographs one at a time is not what someone adding a project's album wants. One file on
   * its own still opens in the frame, because one photograph is worth a look before it goes up.
   */
  readonly multiple = input(false);
  /** What the picture belongs to. A unit or a project puts it in that record's library. */
  readonly propertyId = input<string | null>(null);
  readonly projectId = input<string | null>(null);
  /** The part of the upload that has already left the browser, so a large file is not a silent wait. */
  readonly progress = signal<number | null>(null);

  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly editing = signal<{ file: File } | null>(null);
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly panelRef = viewChild<ElementRef<HTMLElement>>('editorPanel');
  private image: HTMLImageElement | null = null;
  private rotation = 0;
  private crop = { x: 0, y: 0, w: 0, h: 0 };
  private dragging: { x: number; y: number } | null = null;
  private scale = 1;

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  async chosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    if (files.length > 1) {
      this.busy.set(true);
      this.error.set(null);
      try {
        for (const one of files) await this.send(one, true);
      } finally {
        this.busy.set(false);
      }
      return;
    }
    const file = files[0];
    this.error.set(null);
    if (file.type.startsWith('video/')) {
      // A film is not edited here: an inbox cannot play one, and the poster comes from the server. It goes straight up.
      await this.send(file);
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      this.image = image;
      this.rotation = 0;
      this.crop = { x: 0, y: 0, w: image.naturalWidth, h: image.naturalHeight };
      this.editing.set({ file });
      this.lockPage();
      setTimeout(() => { this.paint(); this.panelRef()?.nativeElement.focus(); });
    };
    image.onerror = () => { this.error.set(this.t('upload.unreadable', 'That file could not be opened as a picture.')); };
    image.src = url;
  }

  cancel(): void {
    this.editing.set(null);
    this.image = null;
    this.unlockPage();
  }

  /**
   * A dialog over the page must not let the page move behind it. The scrollbar is measured before it is removed and
   * given back as padding, so nothing shifts sideways when the dialog opens or closes.
   */
  private lockedPadding: string | null = null;

  private lockPage(): void {
    const body = document.body;
    const gap = window.innerWidth - document.documentElement.clientWidth;
    this.lockedPadding = body.style.paddingInlineEnd;
    if (gap > 0) body.style.paddingInlineEnd = `${gap}px`;
    body.style.overflow = 'hidden';
  }

  private unlockPage(): void {
    const body = document.body;
    body.style.overflow = '';
    body.style.paddingInlineEnd = this.lockedPadding ?? '';
    this.lockedPadding = null;
  }

  rotate(degrees: number): void {
    this.rotation = (this.rotation + degrees + 360) % 360;
    this.paint();
  }

  /** The picture is drawn to fit the stage; the crop is kept in image pixels so the export is exact. */
  private paint(): void {
    const canvas = this.canvasRef()?.nativeElement;
    const image = this.image;
    if (!canvas || !image) return;
    const swapped = this.rotation === 90 || this.rotation === 270;
    const iw = swapped ? image.naturalHeight : image.naturalWidth;
    const ih = swapped ? image.naturalWidth : image.naturalHeight;
    const box = canvas.parentElement?.getBoundingClientRect();
    const maxW = Math.max(240, (box?.width ?? 520) - 24);
    this.scale = Math.min(1, maxW / iw);
    canvas.width = Math.round(iw * this.scale);
    canvas.height = Math.round(ih * this.scale);
    const context = canvas.getContext('2d');
    if (!context) return;
    context.save();
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate((this.rotation * Math.PI) / 180);
    const dw = image.naturalWidth * this.scale;
    const dh = image.naturalHeight * this.scale;
    context.drawImage(image, -dw / 2, -dh / 2, dw, dh);
    context.restore();
    // The chosen part, dimmed outside the selection.
    const c = this.cropOnScreen();
    context.fillStyle = 'rgba(8, 9, 12, 0.55)';
    context.fillRect(0, 0, canvas.width, c.y);
    context.fillRect(0, c.y + c.h, canvas.width, canvas.height - c.y - c.h);
    context.fillRect(0, c.y, c.x, c.h);
    context.fillRect(c.x + c.w, c.y, canvas.width - c.x - c.w, c.h);
    context.strokeStyle = '#C4973A';
    context.lineWidth = 2;
    context.strokeRect(c.x, c.y, c.w, c.h);
  }

  private cropOnScreen(): { x: number; y: number; w: number; h: number } {
    return { x: this.crop.x * this.scale, y: this.crop.y * this.scale, w: this.crop.w * this.scale, h: this.crop.h * this.scale };
  }

  startCrop(event: PointerEvent): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas || !this.image) return;
    const rect = canvas.getBoundingClientRect();
    this.dragging = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  moveCrop(event: PointerEvent): void {
    if (!this.dragging) return;
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x2 = Math.min(Math.max(0, event.clientX - rect.left), canvas.width);
    const y2 = Math.min(Math.max(0, event.clientY - rect.top), canvas.height);
    const x1 = Math.min(this.dragging.x, x2);
    const y1 = Math.min(this.dragging.y, y2);
    const w = Math.abs(x2 - this.dragging.x);
    const h = Math.abs(y2 - this.dragging.y);
    if (w < 8 || h < 8) return;
    this.crop = { x: x1 / this.scale, y: y1 / this.scale, w: w / this.scale, h: h / this.scale };
    this.paint();
  }

  endCrop(): void { this.dragging = null; }

  cropLabel(): string {
    return `${Math.round(this.crop.w)} × ${Math.round(this.crop.h)}`;
  }

  /** The approved picture, drawn once more at the chosen size, then handed to the same upload the library uses. */
  async apply(): Promise<void> {
    const image = this.image;
    if (!image) return;
    const swapped = this.rotation === 90 || this.rotation === 270;
    const sourceW = swapped ? image.naturalHeight : image.naturalWidth;
    const sourceH = swapped ? image.naturalWidth : image.naturalHeight;
    const crop = this.crop;
    const longest = Math.max(crop.w, crop.h);
    const factor = longest > this.maxEdge() ? this.maxEdge() / longest : 1;
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(crop.w * factor));
    out.height = Math.max(1, Math.round(crop.h * factor));
    const context = out.getContext('2d');
    if (!context) return;
    // Draw the rotated picture, offset so the crop's top-left lands at the origin.
    context.save();
    const rotatedW = sourceW;
    const rotatedH = sourceH;
    context.translate(-crop.x * factor, -crop.y * factor);
    context.scale(factor, factor);
    context.translate(rotatedW / 2, rotatedH / 2);
    context.rotate((this.rotation * Math.PI) / 180);
    context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
    context.restore();
    const blob = await new Promise<Blob | null>(resolve => out.toBlob(resolve, 'image/webp', 0.9));
    if (!blob) { this.error.set(this.t('upload.failed', 'That picture could not be prepared.')); return; }
    const name = (this.editing()?.file.name ?? 'picture').replace(/\.[^.]+$/, '') + '.webp';
    this.editing.set(null);
    await this.send(new File([blob], name, { type: 'image/webp' }));
  }

  /** "Uploading… 40%" while the parts go up, and a plain word before the first part has landed. */
  working(): string {
    const percent = this.progress();
    const label = this.t('upload.working', 'Uploading…');
    return percent === null ? label : `${label} ${percent}%`;
  }

  private async send(file: File, keepBusy = false): Promise<void> {
    if (!this.directUpload()) {
      this.image = null;
      this.picked.emit(file);
      return;
    }
    if (!keepBusy) this.busy.set(true);
    this.error.set(null);
    try {
      this.progress.set(0);
      const media = await this.uploader.upload(file, {
        propertyId: this.propertyId() ?? undefined,
        projectId: this.projectId() ?? undefined,
        onProgress: percent => this.progress.set(percent)
      });
      if (!media.url) throw new Error('the upload answered with no address');
      this.uploaded.emit({ media, url: media.url });
    } catch (error) {
      this.error.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
    } finally {
      if (!keepBusy) this.busy.set(false);
      this.progress.set(null);
      this.image = null;
    }
  }
}
