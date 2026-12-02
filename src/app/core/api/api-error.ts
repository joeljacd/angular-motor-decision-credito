import { HttpErrorResponse } from '@angular/common/http';

// Origen: specs/002-modulo-seguridad/spec.md (FR-008) · tasks.md (T012)
// Origen: specs/001-login/spec.md (FR-012) · tasks.md (T020)
// Origen: specs/002-modulo-seguridad/spec.md (FR-008) · tasks.md (T040, T041)
// Origen: specs/003-canales-productos/spec.md (FR-012) · tasks.md (T013)

/**
 * Error con forma de HttpErrorResponse mínima, para que los simuladores se comporten como el backend real. Vive aquí (no en
 * `mock/`) porque las pantallas lo reconocen: así la compilación de producción no arrastra los simuladores (FR-012).
 */
export class MockApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Código del motor (`BA-…`), como en el cuerpo del error real. */
    readonly code?: string,
    /** Campos con error (`details[].field`). */
    readonly details?: { field: string }[],
  ) {
    super(message);
  }
}

/** Error del servicio reducido a lo que el portal necesita: estado HTTP, código `BA-…` y campos con error. */
export interface ApiErrorInfo {
  status: number;
  code: string | null;
  fields: string[];
}

interface ErrorBody {
  code?: string;
  details?: { field?: string }[];
  /** Envoltura del motor: `{ success, data, error: { code, details }, meta }`. */
  error?: ErrorBody | null;
}

/** Pre-alta repetida: llega con 409 pero no es un conflicto de versión (no abre el diálogo global). */
export const ALREADY_ENROLLED = 'BA-SEC-ALREADY-ENROLLED';

/** Ya hay una solicitud pendiente sobre el elemento: llega con 409 pero tampoco es un conflicto de versión; lo muestra quien pidió el cambio. */
export const PENDING_REQUEST = 'BA-CRE-3512';

/** Lee el error de `HttpErrorResponse` (cuerpo plano o envoltura del motor) o del simulador (`MockApiError`), sin depender de su clase. */
export function readApiError(err: unknown): ApiErrorInfo {
  if (err instanceof HttpErrorResponse) return fromBody(err.status, err.error as ErrorBody | null);
  if (err && typeof err === 'object' && typeof (err as { status?: unknown }).status === 'number') {
    return fromBody((err as { status: number }).status, err as ErrorBody);
  }
  return { status: 0, code: null, fields: [] };
}

/**
 * Clave de texto para el error: código `BA-SEC-…` (también «ya tiene alta», que viene con 409), «ya hay una solicitud pendiente» (`BA-CRE-3512`, 409),
 * conflicto de versión (409, incluido `BA-CRE-3511`),
 * validación (`BA-CRE-1201`), llave de firma no disponible (`BA-CRE-5002` / 503) o el genérico.
 */
export function errorMessageKey(info: ApiErrorInfo, fallback = 'sec.error.generic'): string {
  if (info.code?.startsWith('BA-SEC-')) return `sec.error.${info.code}`;
  if (info.code === PENDING_REQUEST) return 'cp.error.pending';
  if (info.status === 409) return 'sec.error.conflict';
  if (info.code === 'BA-CRE-1201') return 'sec.error.validation';
  if (info.code === 'BA-CRE-5002' || info.status === 503) return 'sec.error.keyUnavailable';
  return fallback;
}

function fromBody(status: number, raw: ErrorBody | null): ApiErrorInfo {
  const body = raw?.error && typeof raw.error === 'object' ? raw.error : raw;
  const fields = (body?.details ?? []).map((d) => d.field).filter((f): f is string => !!f);
  return { status, code: typeof body?.code === 'string' ? body.code : null, fields };
}
