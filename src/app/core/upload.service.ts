import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { DEFAULT_TENANT, TENANT_HEADER } from './api.config';
import { Media } from './models';
import { readStored } from './browser';

export interface UploadOptions { propertyId?: string; projectId?: string; isCover?: boolean; sortOrder?: number; onProgress?: (percent: number) => void }

export interface UploadSession {
  id: string; fileName: string; contentType: string; sizeBytes: number; chunkSize: number;
  totalChunks: number; receivedChunks: number[]; status: string;
}

/**
 * Compress in the browser, then send the file in fixed size parts and let the server reassemble it.
 * A dropped connection resumes from the parts the server already holds.
 */
@Injectable({ providedIn: 'root' })
export class UploadService {
  private readonly api = inject(ApiService);
  private static readonly CHUNK_SIZE = 10 * 1024 * 1024;
  private static readonly MAX_EDGE = 2400;

  async upload(file: File, options: UploadOptions = {}): Promise<Media> {
    const prepared = await this.compress(file);
    const checksum = await this.sha256(prepared);

    const session = await firstValueFrom(this.api.post<UploadSession>('/api/admin/uploads', {
      fileName: prepared.name,
      contentType: prepared.type || file.type,
      sizeBytes: prepared.size,
      chunkSize: UploadService.CHUNK_SIZE,
      checksum,
      propertyId: options.propertyId ?? null,
      projectId: options.projectId ?? null,
      isCover: options.isCover ?? false,
      sortOrder: options.sortOrder ?? 0
    }));

    const already = new Set(session.receivedChunks);
    let sent = already.size;
    for (let index = 0; index < session.totalChunks; index++) {
      if (already.has(index)) continue;
      const start = index * session.chunkSize;
      const blob = prepared.slice(start, Math.min(start + session.chunkSize, prepared.size));
      await fetch(this.api.url(`/api/admin/uploads/${session.id}/parts/${index}`), {
        method: 'PUT',
        headers: this.authHeaders(),
        body: blob
      }).then(response => {
        if (!response.ok) throw new Error(`Part ${index} failed with ${response.status}`);
      });
      sent++;
      options.onProgress?.(Math.round((sent / session.totalChunks) * 100));
    }

    const result = await firstValueFrom(this.api.post<{ media: Media; checksum: string }>(`/api/admin/uploads/${session.id}/complete`, {}));
    return result.media;
  }

  /** Images are re-encoded to WebP and capped at 2400px before anything leaves the browser. */
  private async compress(file: File): Promise<File> {
    if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;

    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return file;

    const scale = Math.min(1, UploadService.MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.86));
    if (!blob || blob.size >= file.size) return file;

    const name = file.name.replace(/\.[^.]+$/, '') + '.webp';
    return new File([blob], name, { type: 'image/webp' });
  }

  private async sha256(blob: Blob): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  private authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (DEFAULT_TENANT) headers[TENANT_HEADER] = DEFAULT_TENANT;
    const token = readStored('enhance.token');
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }
}
