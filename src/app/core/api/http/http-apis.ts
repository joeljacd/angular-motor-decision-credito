import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { APP_CONFIG } from '../../config/app-config';
import { ChangeRequest, ChangeRequestsApi, NewChangeRequest } from '../change-requests.api';

// Origen: specs/001-login/spec.md (FR-015) · tasks.md (T023)

/**
 * Implementaciones contra el backend real.
 * ⚠ Las rutas y payloads son una PROPUESTA de contrato: confirmarlas con el equipo de backend.
 */
abstract class HttpBase {
  protected readonly http = inject(HttpClient);
  protected readonly base = inject(APP_CONFIG).adminApiBaseUrl;
}

@Injectable()
export class HttpChangeRequestsApi extends HttpBase implements ChangeRequestsApi {
  list(): Observable<ChangeRequest[]> {
    return this.http.get<ChangeRequest[]>(`${this.base}/change-requests`);
  }
  create(request: NewChangeRequest): Observable<ChangeRequest> {
    return this.http.post<ChangeRequest>(`${this.base}/change-requests`, request);
  }
  cancel(id: string): Observable<ChangeRequest> {
    return this.http.post<ChangeRequest>(`${this.url(id)}/cancel`, {});
  }
  approve(id: string): Observable<ChangeRequest> {
    return this.http.post<ChangeRequest>(`${this.url(id)}/approve`, {});
  }
  reject(id: string, comment: string): Observable<ChangeRequest> {
    return this.http.post<ChangeRequest>(`${this.url(id)}/reject`, { comment });
  }
  private url(id: string): string {
    return `${this.base}/change-requests/${encodeURIComponent(id)}`;
  }
}
