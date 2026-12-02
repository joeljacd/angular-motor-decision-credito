// Origen: specs/003-canales-productos/spec.md (FR-016) · tasks.md (T025)

/**
 * Aritmética de fechas. El formato y la lectura de fechas de texto (dd/MM/yyyy…) viven en `DateFormatService` (`core/config`): salen del parámetro de
 * configuración y no se escriben a mano en cada pantalla.
 */
export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}
