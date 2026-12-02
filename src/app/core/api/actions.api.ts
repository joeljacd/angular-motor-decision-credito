import { Observable } from 'rxjs';

// Origen: specs/004-acciones/spec.md (FR-001, FR-005, FR-008) · tasks.md (T003, T005)
// Origen: specs/004-acciones/spec.md (FR-001, FR-005, FR-008) · tasks.md (T003)

/** Color de una acción en el portal. El servicio lo envía como `VERDE`, `AMARILLO`, `ROJO` o `GRIS`. */
export type ActionColor = 'green' | 'yellow' | 'red' | 'gray';

export const ACTION_COLORS: readonly ActionColor[] = ['green', 'yellow', 'red', 'gray'];

const WIRE_COLORS: Record<ActionColor, string> = { green: 'VERDE', yellow: 'AMARILLO', red: 'ROJO', gray: 'GRIS' };

/** Del color del portal al del servicio (`green` → `VERDE`). */
export const toWireColor = (color: ActionColor): string => WIRE_COLORS[color];

/** Del color del servicio al del portal; un valor desconocido se pinta gris (no rompe la tabla). */
export const fromWireColor = (wire: string): ActionColor => ACTION_COLORS.find((c) => WIRE_COLORS[c] === wire?.toUpperCase()) ?? 'gray';

/** Acción: el resultado que devuelve una política. La severidad es única y la mayor prevalece al combinar resultados. */
export interface ActionMaster {
  /** 1 a 5 caracteres `A–Z` o `0–9`, único; no se edita después del alta. */
  code: string;
  /** Obligatorio, hasta 100 caracteres. */
  name: string;
  /** Entero de 1 a 32 767, único entre acciones (`BA-CRE-1220`). */
  severity: number;
  color: ActionColor;
  /** Llega como `stopsEvaluation`: la acción detiene la evaluación. */
  stops: boolean;
  active: boolean;
  /** Versión de fila del servicio (conflicto `BA-CRE-3511`). */
  rowVersion: number;
  updatedBy: string;
  /** ISO con zona; se muestra con el formato de fecha del portal. */
  updatedAt: string;
  createdBy: string;
  createdAt: string;
}

/** Salida de la política donde se usa la acción: cumple, no cumple o dato faltante. */
export type UsageResult = 'PASS' | 'FAIL' | 'MISSING';

/** Una política de una versión en borrador o publicada que usa la acción (`GET /actions/{code}/usage`). */
export interface ActionUsage {
  policyCode: string;
  result: UsageResult;
  channelCode: string;
  productCode: string;
  flowVersion: number;
  flowStatus: 'DRAFT' | 'PUBLISHED';
}

export abstract class ActionsApi {
  /** `GET /actions` (todas las páginas), ordenadas por severidad. */
  abstract actions(): Observable<ActionMaster[]>;
  /** `GET /actions/{code}/usage` (todas las páginas). Lista vacía = la acción se puede desactivar. 404 si el código no existe. */
  abstract usage(code: string): Observable<ActionUsage[]>;
}
