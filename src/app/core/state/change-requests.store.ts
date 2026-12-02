import { inject, Injectable, signal } from '@angular/core';
import { finalize, Observable, tap } from 'rxjs';
import { ChangeRequest, ChangeRequestsApi, NewChangeRequest } from '../api/change-requests.api';

// Origen: specs/002-modulo-seguridad/spec.md (FR-001) · tasks.md (T044)
// Origen: specs/003-canales-productos/spec.md (FR-010, FR-013) · tasks.md (T012)

@Injectable({ providedIn: 'root' })
export class ChangeRequestsStore {
  private readonly api = inject(ChangeRequestsApi);

  private readonly _items = signal<ChangeRequest[]>([]);
  private readonly _loading = signal(false);
  private readonly _loaded = signal(false);
  private readonly _error = signal<string | null>(null);

  readonly items = this._items.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly loaded = this._loaded.asReadonly();
  readonly error = this._error.asReadonly();

  /**
   * Solicitud **pendiente** de un elemento (tipo y clave del servicio: `CHANNEL` `1`, `CHANNEL_PRODUCT` `1/2`…), o `undefined`. Se identifica por
   * tipo y clave, no por el texto que se muestra.
   */
  pendingOf(entityType: string, entityKey: string): ChangeRequest | undefined {
    return this._items().find((r) => r.status === 'pending' && r.entityType === entityType && r.entityKey === entityKey);
  }

  /**
   * Carga las solicitudes **pendientes**. Mientras «Solicitudes de cambio» no tenga su spec, esa pantalla y la bandeja «Puedo aprobar» ven solo
   * las pendientes con el servicio real (la spec 003 solo necesita saber qué está pendiente).
   */
  load(force = false): void {
    if (this._loading() || (this._loaded() && !force)) return;
    this._loading.set(true);
    this._error.set(null);
    this.api
      .list({ status: 'pending' })
      .pipe(finalize(() => this._loading.set(false)))
      .subscribe({
        next: (items) => {
          // Sin contrato mapeado (p. ej. la envoltura del backend real): se trata como error y no rompe el resto del portal.
          if (!Array.isArray(items)) {
            this._error.set('No fue posible cargar las solicitudes.');
            return;
          }
          this._items.set(items);
          this._loaded.set(true);
        },
        error: () => this._error.set('No fue posible cargar las solicitudes.'),
      });
  }

  create(request: NewChangeRequest): Observable<ChangeRequest> {
    return this.api.create(request).pipe(tap((created) => this._items.update((list) => [created, ...list])));
  }

  cancel(id: string): Observable<ChangeRequest> {
    return this.api.cancel(id).pipe(tap((updated) => this.replace(updated)));
  }

  approve(id: string): Observable<ChangeRequest> {
    return this.api.approve(id).pipe(tap((updated) => this.replace(updated)));
  }

  reject(id: string, comment: string): Observable<ChangeRequest> {
    return this.api.reject(id, comment).pipe(tap((updated) => this.replace(updated)));
  }

  private replace(updated: ChangeRequest): void {
    this._items.update((list) => list.map((r) => (r.id === updated.id ? updated : r)));
  }

  reset(): void {
    this._items.set([]);
    this._loaded.set(false);
  }
}
