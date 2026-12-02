import { Observable } from 'rxjs';

// Origen: specs/004-acciones/spec.md (FR-006) · tasks.md (T004)
// Origen: specs/003-canales-productos/spec.md (FR-006, FR-007, FR-010, FR-013) · tasks.md (T007, T038)

export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'expired';

/** Tipos de elemento del servicio que esta versión del portal sabe pedir (`entityType`). */
export type EntityType = 'CHANNEL' | 'PRODUCT' | 'CHANNEL_PRODUCT' | 'ACTION';
/** Operación de la solicitud (`operation`). */
export type EntityOperation = 'CREATE' | 'UPDATE' | 'ENABLE' | 'DISABLE';

/** Solicitud estructurada, como la espera el servicio: `{ entityType, entityKey, operation, proposedValue }`. Sin comentario: el servicio no lo guarda al crear. */
export interface EntityChange {
  type: EntityType;
  /** Código (`1`) o `canal/producto` (`1/2`). */
  key: string;
  operation: EntityOperation;
  /** `{ name, active }` en altas y cambios de canales y productos; una acción lleva además `severity`, `color` y `stopsEvaluation`; sin valor al habilitar o deshabilitar. */
  value?: { name?: string; active?: boolean; severity?: number; color?: string; stopsEvaluation?: boolean } | null;
  /** «Comentario para el aprobador». El portal lo envía solo si `features.requestComment` está activo (el servicio todavía no lo guarda). */
  comment?: string;
}

export interface ChangeRequest {
  id: string;
  /** Tipo de elemento: Canal, Producto, Acción, Parámetro, Catálogo, Rol, Sellado… */
  type: string;
  element: string;
  action: string;
  /** Usuario de red del solicitante. */
  requester: string;
  /** dd/MM/yyyy */
  date: string;
  expiresAt: string;
  status: RequestStatus;
  /** El elemento cambió desde que se hizo la solicitud: debe rehacerse (conflicto 409 al aprobar). */
  stale?: boolean;
  approver?: string;
  rejectionReason?: string;
  current: Record<string, string>;
  proposed: Record<string, string>;
  comment: string;
  /** Con el servicio real: tipo, clave y operación de la solicitud (así se reconoce lo pendiente de un elemento). */
  entityType?: string;
  entityKey?: string;
  operation?: string;
}

/**
 * Datos para crear una solicitud; el backend asigna id, fechas y solicitante. Los campos de texto los usan los simuladores y las pantallas
 * que aún no hablan con el servicio; con `entity`, el adaptador HTTP envía solo la solicitud estructurada.
 */
export type NewChangeRequest = Pick<ChangeRequest, 'type' | 'element' | 'action' | 'current' | 'proposed' | 'comment'> & { entity?: EntityChange };

/** Filtro del listado: con `status` el servicio devuelve solo ese estado (`?status=PENDING`). */
export interface ChangeRequestFilter {
  status?: RequestStatus;
}

export abstract class ChangeRequestsApi {
  /** GET /change-requests (todas las páginas; con `filter.status`, solo ese estado) */
  abstract list(filter?: ChangeRequestFilter): Observable<ChangeRequest[]>;
  /** POST /change-requests */
  abstract create(request: NewChangeRequest): Observable<ChangeRequest>;
  /** POST /change-requests/{id}/cancel */
  abstract cancel(id: string): Observable<ChangeRequest>;
  /** POST /change-requests/{id}/approve — 409 si el elemento cambió; 403 si es el propio solicitante. */
  abstract approve(id: string): Observable<ChangeRequest>;
  /** POST /change-requests/{id}/reject  { comment } */
  abstract reject(id: string, comment: string): Observable<ChangeRequest>;
}
