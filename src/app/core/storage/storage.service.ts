import { Injectable } from '@angular/core';

// Origen: specs/001-login/spec.md (FR-009) · tasks.md (T018)

/** Prefijo de las claves del portal (el evento `storage` entre pestañas lo trae completo). */
export const STORAGE_PREFIX = 'bamz.portal.';
const PREFIX = STORAGE_PREFIX;

/** Acceso tipado y seguro (try/catch) a localStorage / sessionStorage. */
@Injectable({ providedIn: 'root' })
export class StorageService {
  readonly local = this.wrap(() => localStorage);
  /** Datos de sesión: se pierden al cerrar la pestaña (preferible para tokens). */
  readonly session = this.wrap(() => sessionStorage);

  private wrap(getStore: () => Storage) {
    return {
      get: <T>(key: string): T | null => {
        try {
          const raw = getStore().getItem(PREFIX + key);
          return raw === null ? null : (JSON.parse(raw) as T);
        } catch {
          return null;
        }
      },
      set: (key: string, value: unknown): void => {
        try {
          getStore().setItem(PREFIX + key, JSON.stringify(value));
        } catch {
          /* almacenamiento no disponible / lleno: se ignora */
        }
      },
      remove: (key: string): void => {
        try {
          getStore().removeItem(PREFIX + key);
        } catch {
          /* noop */
        }
      },
    };
  }
}
