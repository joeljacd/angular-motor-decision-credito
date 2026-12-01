import { InjectionToken } from '@angular/core';

// Origen: specs/001-login/spec.md (FR-008) · tasks.md (T017)

/**
 * Reloj real (milisegundos) para el vencimiento de los tokens. Es aparte de `NOW` (`core/util/clock.ts`), que puede fijar
 * la fecha de la demostración: los tokens siempre se miden con la hora real. Las pruebas lo reemplazan.
 */
export const CLOCK = new InjectionToken<() => number>('CLOCK', {
  providedIn: 'root',
  factory: () => () => Date.now(),
});
