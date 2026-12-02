import { Observable } from 'rxjs';

// Origen: specs/003-canales-productos/spec.md (FR-001, FR-003, FR-004) · tasks.md (T006, T030)

/** Canal o producto (misma forma). Las versiones de flujo no vienen en el listado: se calculan aparte (`VersionCounts`). */
export interface MasterCode {
  /** 1 a 4 dígitos (`^[0-9]{1,4}$`), único en su tabla; no se edita después del alta. */
  code: string;
  /** Obligatorio, hasta 100 caracteres, sin espacios al inicio ni al final. */
  name: string;
  /** Llega como `active` del servicio. */
  enabled: boolean;
  /** Versión de fila del servicio (conflicto `BA-CRE-3511`). */
  rowVersion: number;
  updatedBy: string;
  /** ISO con zona; se muestra con el formato de fecha del portal. */
  updatedAt: string;
  createdBy: string;
  createdAt: string;
}

/** Combinación canal–producto. Si no está en el listado, **no existe** (distinto de «existe deshabilitada»). */
export interface ChannelProduct {
  channel: string;
  product: string;
  enabled: boolean;
  rowVersion: number;
  updatedBy: string;
  updatedAt: string;
  createdBy: string;
  createdAt: string;
}

/**
 * Estado de una celda de la matriz: `none` no existe, `off` existe deshabilitada, `on` existe habilitada.
 * Define la operación que se pide: `CREATE`, `ENABLE` o `DISABLE` respectivamente (research R-6).
 */
export type CellState = 'none' | 'off' | 'on';

/** Clave lógica de una combinación: `canal/producto` (por ejemplo `1/2`). */
export const comboKey = (channel: string, product: string): string => `${channel}/${product}`;

/** Cuántas versiones de flujo tiene cada canal y cada producto (suma de sus combinaciones). Un código sin combinaciones no aparece: tiene 0. */
export interface VersionCounts {
  channels: Record<string, number>;
  products: Record<string, number>;
}

export abstract class ChannelsProductsApi {
  /** GET /channels (todas las páginas). */
  abstract channels(): Observable<MasterCode[]>;
  /** GET /products (todas las páginas). */
  abstract products(): Observable<MasterCode[]>;
  /** GET /channel-products (todas las páginas). */
  abstract channelProducts(): Observable<ChannelProduct[]>;
  /**
   * Versiones de flujo por canal y por producto, a partir de las combinaciones ya cargadas. `null` si no se pudo obtener (sin permiso de Flujos, error):
   * en ese caso la pantalla muestra «—» y no ofrece «Solicitar eliminar».
   */
  abstract versionCounts(combos: ChannelProduct[]): Observable<VersionCounts | null>;
}
