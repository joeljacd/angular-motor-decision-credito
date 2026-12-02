import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { APP_CONFIG } from '../../config/app-config';
import { DateFormatService } from '../../config/date-format.service';
import { ChangeRequest, ChangeRequestFilter, ChangeRequestsApi, NewChangeRequest, RequestStatus } from '../change-requests.api';
import { Envelope, Page, readAllPages, unwrap } from './envelope';

// Origen: specs/001-login/spec.md (FR-015) · tasks.md (T023)
// Origen: specs/003-canales-productos/spec.md (FR-006, FR-007, FR-010, FR-013, FR-016) · tasks.md (T009, T038)

/** Solicitud de cambio como la devuelve el servicio (`ChangeRequest` del OpenAPI 1.5.0). */
interface ChangeRequestWire {
  id: number;
  entityType: string;
  entityKey: string;
  operation: string;
  status: string;
  currentValue: Record<string, unknown> | null;
  proposedValue: Record<string, unknown> | null;
  requestedBy: string;
  requestedAt: string;
  decidedBy?: string | null;
  decisionComment?: string | null;
  expiresAt: string;
}

const TYPE_LABEL: Record<string, string> = {
  CHANNEL: 'Canal',
  PRODUCT: 'Producto',
  CHANNEL_PRODUCT: 'Canal–producto',
  ACTION: 'Acción',
  PARAMETER: 'Parámetro',
  CATALOG: 'Catálogo',
  ADMIN_ROLE: 'Rol',
  FLOW_VALIDITY: 'Vigencia',
  SEAL_VERSION: 'Sellado de versión',
  GLOBAL_SEAL: 'Sellado global',
};
const ACTION_LABEL: Record<string, string> = {
  CREATE: 'Alta',
  UPDATE: 'Cambio',
  DELETE: 'Baja',
  ENABLE: 'Habilitar',
  DISABLE: 'Deshabilitar',
  CLOSE: 'Cierre',
  SEAL: 'Sellado',
};
const STATUSES: readonly RequestStatus[] = ['pending', 'approved', 'rejected', 'cancelled', 'expired'];

/** Objeto del servicio → pares texto → texto, que es lo que muestran las pantallas de solicitudes. */
const flatten = (value: Record<string, unknown> | null): Record<string, string> =>
  Object.fromEntries(Object.entries(value ?? {}).map(([key, v]) => [key, typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)]));

/**
 * Solicitudes de cambio contra el servicio. Esta versión cubre **listar** y **crear** (spec 003); aprobar, rechazar y cancelar siguen con las
 * rutas anteriores hasta la spec de «Solicitudes de cambio» (FR-015).
 */
@Injectable()
export class HttpChangeRequestsApi extends ChangeRequestsApi {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);
  private readonly base = this.config.adminApiBaseUrl;
  private readonly dates = inject(DateFormatService);

  list(filter?: ChangeRequestFilter): Observable<ChangeRequest[]> {
    return readAllPages<ChangeRequestWire>((page, pageSize) => {
      let params = new HttpParams().set('page', page).set('pageSize', pageSize).set('sort', '-requestedAt');
      if (filter?.status) params = params.set('status', filter.status.toUpperCase());
      return this.http.get<Envelope<Page<ChangeRequestWire>>>(`${this.base}/change-requests`, { params }).pipe(unwrap<Page<ChangeRequestWire>>());
    }).pipe(map((rows) => rows.map((row) => this.fromWire(row))));
  }

  create(request: NewChangeRequest): Observable<ChangeRequest> {
    const { entity } = request;
    // Con `entity`, el servicio recibe la solicitud estructurada. El comentario viaja solo si el servicio ya lo guarda (`features.requestComment`).
    if (!entity) return this.http.post<ChangeRequest>(`${this.base}/change-requests`, request);
    const comment = entity.comment?.trim();
    const body = {
      entityType: entity.type,
      entityKey: entity.key,
      operation: entity.operation,
      proposedValue: entity.value ?? null,
      ...(this.config.features.requestComment && comment ? { comment } : {}),
    };
    return this.http.post<Envelope<ChangeRequestWire>>(`${this.base}/change-requests`, body).pipe(
      unwrap<ChangeRequestWire>(),
      map((row) => this.fromWire(row)),
    );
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

  private fromWire(w: ChangeRequestWire): ChangeRequest {
    const status = w.status.toLowerCase() as RequestStatus;
    return {
      id: String(w.id),
      type: TYPE_LABEL[w.entityType] ?? w.entityType,
      element: w.entityKey,
      action: ACTION_LABEL[w.operation] ?? w.operation,
      requester: w.requestedBy,
      date: this.dates.date(w.requestedAt),
      expiresAt: this.dates.date(w.expiresAt),
      status: STATUSES.includes(status) ? status : 'pending',
      approver: w.decidedBy ?? undefined,
      rejectionReason: status === 'rejected' ? (w.decisionComment ?? undefined) : undefined,
      current: flatten(w.currentValue),
      proposed: flatten(w.proposedValue),
      comment: w.decisionComment ?? '',
      entityType: w.entityType,
      entityKey: w.entityKey,
      operation: w.operation,
    };
  }
}
