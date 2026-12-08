import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL, DEFAULT_TENANT, TENANT_HEADER } from './api.config';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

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

  put<T>(path: string, body: unknown): Observable<T> {
    return this.http.put<T>(this.url(path), body, { headers: this.headers(true) });
  }

  patch<T>(path: string, body: unknown): Observable<T> {
    return this.http.patch<T>(this.url(path), body, { headers: this.headers(true) });
  }

  delete<T>(path: string): Observable<T> {
    return this.http.delete<T>(this.url(path), { headers: this.headers() });
  }

  upload<T>(path: string, form: FormData): Observable<T> {
    return this.http.post<T>(this.url(path), form, { headers: this.headers() });
  }

  private headers(json = false): HttpHeaders {
    let headers = new HttpHeaders();
    if (DEFAULT_TENANT) headers = headers.set(TENANT_HEADER, DEFAULT_TENANT);
    if (json) headers = headers.set('Content-Type', 'application/json');
    const token = localStorage.getItem('enhance.token');
    if (token) headers = headers.set('Authorization', `Bearer ${token}`);
    return headers;
  }
}
