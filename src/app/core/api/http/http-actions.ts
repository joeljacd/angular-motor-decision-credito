import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { APP_CONFIG } from '../../config/app-config';
import { ActionMaster, ActionsApi, ActionUsage, fromWireColor } from '../actions.api';
import { Envelope, Page, readAllPages, unwrap } from './envelope';

// Origen: specs/004-acciones/spec.md (FR-001, FR-008) · tasks.md (T005)

/** Fila de `GET /actions`: los campos de la acción y la auditoría (`AuditFields` del OpenAPI). */
interface ActionWire {
  code: string;
  name: string;
  severity: number;
  color: string;
  stopsEvaluation: boolean;
  active: boolean;
  rowVersion: number;
  updatedBy: string;
  updatedAt: string;
  createdBy: string;
  createdAt: string;
}

const fromWire = (w: ActionWire): ActionMaster => ({
  code: w.code,
  name: w.name,
  severity: w.severity,
  color: fromWireColor(w.color),
  stops: w.stopsEvaluation,
  active: w.active,
  rowVersion: w.rowVersion,
  updatedBy: w.updatedBy,
  updatedAt: w.updatedAt,
  createdBy: w.createdBy,
  createdAt: w.createdAt,
});

/** Acciones y su uso desde `{adminApiBaseUrl}` (`/actions`, `/actions/{code}/usage`), con todas sus páginas. */
@Injectable()
export class HttpActionsApi extends ActionsApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(APP_CONFIG).adminApiBaseUrl;

  actions(): Observable<ActionMaster[]> {
    return this.all<ActionWire>('actions').pipe(map((rows) => rows.map(fromWire).sort((a, b) => a.severity - b.severity)));
  }

  usage(code: string): Observable<ActionUsage[]> {
    return this.all<ActionUsage>(`actions/${encodeURIComponent(code)}/usage`);
  }

  private all<T>(path: string): Observable<T[]> {
    return readAllPages<T>((page, pageSize) =>
      this.http.get<Envelope<Page<T>>>(`${this.base}/${path}`, { params: new HttpParams().set('page', page).set('pageSize', pageSize) }).pipe(unwrap<Page<T>>()),
    );
  }
}
