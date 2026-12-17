import { Injectable, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, timeout } from 'rxjs';
import { ApiService } from './api.service';
import { AddedBlock, ConsolePage, PageReplaceAnswer, PageWrite, PublicPage } from './platform-page.models';

/** A refused save, with the box the server pointed at when it said which field was wrong. */
export class PageSaveError extends Error {
  constructor(message: string, readonly fieldPath: string | null) {
    super(message);
    this.name = 'PageSaveError';
  }
}

/**
 * The platform page: one read for the console, one write that carries the whole page, and one public read.
 * The write is a single transaction on the server, so a page half saved is not a state this can produce.
 */
@Injectable({ providedIn: 'root' })
export class PlatformPageService {
  private readonly api = inject(ApiService);

  /**
   * What the page renders: the blocks that are on, in the order the operator put them, in the visitor's language,
   * falling back field by field to the page's own words. Anonymous, because a visitor reads it before signing in.
   *
   * No client-side timeout. The page has already painted from its own words by the time this answers, so an answer
   * that arrives late still belongs on the screen, and cutting the call off at eight seconds was the one thing that
   * could leave a visitor on the wrong page for good. A read that fails leaves the page exactly as it was.
   */
  async readPublic(lang: string): Promise<PublicPage> {
    return firstValueFrom(this.api.get<PublicPage>('/api/content/platform/page', { lang }));
  }

  /**
   * The address `readPublic` calls, so a build that could not read the page can name it in the log rather than
   * saying "the API" and leaving the next person to guess which API and which route.
   */
  publicPageUrl(lang: string): string {
    return `${this.api.url('/api/content/platform/page')}?lang=${encodeURIComponent(lang)}`;
  }

  /** Every block, including the ones switched off, with every language on the block and on each item. */
  async read(): Promise<ConsolePage> {
    return firstValueFrom(this.api.get<ConsolePage>('/api/platform/page').pipe(timeout(15000)));
  }

  /**
   * Adds one block. This is the only way a block comes into being: the write refuses any block in `sections` whose id
   * is not already on the page, and the server assigns the id and the key itself. The new block arrives switched off
   * and empty, so the page is read back afterwards rather than guessed at.
   */
  async addBlock(kind: string, afterKey?: string): Promise<{ page: ConsolePage; added: AddedBlock | null }> {
    try {
      const answer = await firstValueFrom(
        this.api.put<{ added?: AddedBlock | null }>('/api/platform/page', { addBlock: { kind, ...(afterKey ? { afterKey } : {}) } })
          .pipe(timeout(20000))
      );
      return { page: await this.read(), added: answer?.added ?? null };
    } catch (error) {
      throw this.describe(error);
    }
  }

  /**
   * Replaces the whole page from a file: the blocks it carries take the page in their order, the ones the page has
   * and the file does not are removed. The server answers with what it did - how many blocks, which it created and
   * which keys it removed - so the screen can say that rather than a bare "saved".
   */
  async replace(page: unknown): Promise<PageReplaceAnswer> {
    try {
      return await firstValueFrom(
        this.api.put<PageReplaceAnswer>('/api/platform/page', page, { mode: 'replace' }).pipe(timeout(30000))
      );
    } catch (error) {
      throw this.describe(error);
    }
  }

  async save(page: PageWrite): Promise<ConsolePage> {
    try {
      return await firstValueFrom(this.api.put<ConsolePage>('/api/platform/page', page).pipe(timeout(20000)));
    } catch (error) {
      throw this.describe(error);
    }
  }

  /**
   * What the server said, kept whole. A validation refusal carries the path of the field it refused -
   * sections[4].items[2].translations.ar.title - so the screen can put the message on that box instead of at the top.
   */
  private describe(error: unknown): PageSaveError {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as { message?: string; error?: string; title?: string; fieldPath?: string; errors?: Record<string, string[]> } | string | null;
      const fieldPath =
        (typeof body === 'object' && body && (body.fieldPath ?? (body.errors ? Object.keys(body.errors)[0] : undefined))) || null;
      const message =
        (typeof body === 'string' && body) ||
        (typeof body === 'object' && body && (body.message ?? body.error ?? body.title)) ||
        (error.status === 0 ? 'The API could not be reached.' : `The save was refused (${error.status}).`);
      return new PageSaveError(String(message), fieldPath ?? null);
    }
    return new PageSaveError(error instanceof Error ? error.message : 'The save failed.', null);
  }
}
