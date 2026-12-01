import { Observable } from 'rxjs';

// Origen: specs/002-modulo-seguridad/spec.md (FR-007, FR-016) · tasks.md (T009, T040)

export type SecurityEntity = 'user' | 'profile';
export type SecurityChangeType = 'created' | 'status' | 'options' | 'roles' | 'members' | 'data';

/** Cambio de seguridad registrado por el servicio (solo lectura). */
export interface SecurityChange {
  id: number | string;
  /** "dd/MM/yyyy HH:mm" */
  at: string;
  /** Usuario de red de quien hizo el cambio. */
  by: string;
  entity: SecurityEntity;
  /** Usuario de red (entity = user) o id del perfil (entity = profile). */
  key: string;
  /** Texto a mostrar del sujeto (lo da el backend; el simulador no lo envía). */
  label?: string;
  type: SecurityChangeType;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

export interface SecurityHistoryFilter {
  entity: SecurityEntity;
  key?: string;
  /** yyyy-MM-dd */
  from?: string;
  /** yyyy-MM-dd */
  to?: string;
  page: number;
  size: number;
}

export interface SecurityHistoryPage {
  items: SecurityChange[];
  total: number;
}

/** Contrato del backend: GET /security/history?entity=&key=&from=&to=&page=&pageSize= (envoltura del motor). */
export abstract class SecurityHistoryApi {
  abstract history(filter: SecurityHistoryFilter): Observable<SecurityHistoryPage>;
}
