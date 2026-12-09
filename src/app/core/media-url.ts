import { Pipe, PipeTransform } from '@angular/core';
import { API_BASE_URL } from './api.config';

/**
 * Uploaded media comes back from the API as a path relative to the API host, `/media/projects/.../original.webp`.
 * A page served from the site's own origin resolves that path against itself and gets the app shell back with a
 * 200, so every photograph renders broken. Anything under /media/ gets the configured API base in front of it,
 * in this one place, whether it is a cover, a gallery image, a video, a poster or a rendition.
 *
 * Absolute URLs, bundled asset paths, inline data and blob previews are left exactly as they are.
 */
export function mediaUrl(url: string | null | undefined): string | null {
  const value = (url ?? '').trim();
  if (!value) return null;
  if (/^(?:https?:)?\/\//i.test(value) || value.startsWith('data:') || value.startsWith('blob:')) return value;
  if (!value.startsWith('/media/')) return value;
  return `${API_BASE_URL.replace(/\/$/, '')}${value}`;
}

@Pipe({ name: 'mediaUrl' })
export class MediaUrlPipe implements PipeTransform {
  transform(value: string | null | undefined): string | null {
    return mediaUrl(value);
  }
}
