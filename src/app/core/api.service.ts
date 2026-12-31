import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL, DEFAULT_TENANT, TENANT_HEADER } from './api.config';
import { siteSlug } from './site-context';
import { readStored, removeStored, writeStored } from './browser';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  /**
   * The workspace this browser is signed in to. A build is served from one address and normally has one workspace,
   * but a visitor who registers from the landing page is inside a workspace the build was not made for, so every
   * request after that sign-in has to name it. Kept in storage so a reload stays in the same workspace.
   */
  private sessionTenant: string | null = readStored('enhance.tenant');

  setSessionTenant(slug: string | null): void {
    this.sessionTenant = slug;
    if (slug) writeStored('enhance.tenant', slug);
    else removeStored('enhance.tenant');
  }

  getSessionTenant(): string | null { return this.sessionTenant; }

  url(path: string): string {
    return `${API_BASE_URL.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
  }

  get<T>(path: string, params: Record<string, string | number | boolean | null | undefined> = {}): Observable<T> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value === null || value === undefined || value === '') continue;
      httpParams = httpParams.set(key, String(value));
    }
    return this.http.get<T>(this.url(path), { params: httpParams, headers: this.headers() });
  }

  post<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<T>(this.url(path), body, { headers: this.headers(true) });
  }

  /**
   * A post that names no workspace and carries no session. Sign-in is the one request that must carry neither: the
   * server resolves the workspace from the account itself, and a stored workspace left over from another sign-in -
   * or a typo in one - would otherwise send the request to a workspace that person is not in and come back as a
   * wrong password.
   *
   * The token has to go for the same reason and a worse one: a browser holding an expired session sent its old token
   * with the new sign-in, the API answered 404 "Unknown tenant" instead of reading the credentials, and the person
   * was told the form had failed while typing the right password. A sign-in is not a signed-in request.
   */
  postWithoutTenant<T>(path: string, body: unknown): Observable<T> {
    const headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    return this.http.post<T>(this.url(path), body, { headers });
  }

  /**
   * A read that names no workspace at all, for the one question whose answer is the session itself: which workspace
   * this token belongs to. A stored workspace left over from something else would make the API refuse the request,
   * and the person would be told their session is over when it is not.
   */
  getWithoutTenant<T>(path: string): Observable<T> {
    let headers = new HttpHeaders();
    const token = readStored('enhance.token');
    if (token) headers = headers.set('Authorization', `Bearer ${token}`);
    return this.http.get<T>(this.url(path), { headers });
  }

  /** A write that carries a query as well as a body, the way a read carries its filters. */
  put<T>(path: string, body: unknown, params: Record<string, string | number | boolean | null | undefined> = {}): Observable<T> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value === null || value === undefined || value === '') continue;
      httpParams = httpParams.set(key, String(value));
    }
    return this.http.put<T>(this.url(path), body, { params: httpParams, headers: this.headers(true) });
  }

  patch<T>(path: string, body: unknown): Observable<T> {
    return this.http.patch<T>(this.url(path), body, { headers: this.headers(true) });
  }

  delete<T>(path: string): Observable<T> {
    return this.http.delete<T>(this.url(path), { headers: this.headers() });
  }

  /** A file the API answers with, such as a contract PDF: the same token and workspace, read as a blob. */
  download(path: string): Observable<Blob> {
    return this.http.get(this.url(path), { headers: this.headers(), responseType: 'blob' });
  }

  upload<T>(path: string, form: FormData): Observable<T> {
    return this.http.post<T>(this.url(path), form, { headers: this.headers() });
  }

  private headers(json = false): HttpHeaders {
    let headers = new HttpHeaders();
    // A visitor reading a workspace's own site names it on every anonymous call; a signed-in person names the
    // workspace their session belongs to; otherwise the build talks to the workspace it was made for.
    const tenant = siteSlug() || this.sessionTenant || DEFAULT_TENANT;
    if (tenant) headers = headers.set(TENANT_HEADER, tenant);
    if (json) headers = headers.set('Content-Type', 'application/json');
    const token = readStored('enhance.token');
    if (token) headers = headers.set('Authorization', `Bearer ${token}`);
    return headers;
  }
}
