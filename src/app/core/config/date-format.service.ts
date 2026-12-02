import { formatDate } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { APP_CONFIG } from './app-config';

// Origen: specs/003-canales-productos/spec.md (FR-016) · tasks.md (T003)

const DAY_MS = 86_400_000;
const pad = (n: number, len = 2) => String(n).padStart(len, '0');

/** Fragmentos del patrón que se leen como número; el resto del patrón son separadores literales. */
const TOKEN = /yyyy|MM|dd|HH|mm|ss/g;
const WIDTH: Record<string, number> = { yyyy: 4, MM: 2, dd: 2, HH: 2, mm: 2, ss: 2 };

/**
 * Único lugar donde el portal da formato y lee fechas: los patrones salen de la configuración (`dateFormat`, `dateTimeFormat`)
 * y no se escriben a mano en cada pantalla. Los formatos son solo numéricos, por eso usa el idioma base sin registrar otros.
 * Las fechas ISO del servicio (con zona) se muestran en la hora local de la persona.
 */
@Injectable({ providedIn: 'root' })
export class DateFormatService {
  private readonly config = inject(APP_CONFIG);

  /** Fecha sin hora (`dateFormat`). Vacío si no hay fecha o no se puede leer. */
  date(value: Date | string | null | undefined): string {
    return this.format(value, this.config.dateFormat);
  }

  /** Fecha con hora (`dateTimeFormat`). */
  dateTime(value: Date | string | null | undefined): string {
    return this.format(value, this.config.dateTimeFormat);
  }

  /**
   * Texto con el formato configurado → `Date` (mediodía local si no trae hora), o `null` si no coincide. Acepta el formato con hora
   * y, si no, el de fecha con texto de sobra detrás (por ejemplo «28/11/2026 21:19»).
   */
  parse(text: string | null | undefined): Date | null {
    const value = (text ?? '').trim();
    if (!value) return null;
    return this.parseWith(value, this.config.dateTimeFormat, true) ?? this.parseWith(value, this.config.dateFormat, false);
  }

  /** Texto → `yyyy-MM-dd` (comparable con `<input type="date">`); vacío si no se puede leer. */
  toIsoDay(text: string | null | undefined): string {
    const date = this.parse(text);
    return date ? `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` : '';
  }

  /** Días enteros desde `today` hasta el texto (negativo = ya pasó); `NaN` si no se puede leer. */
  daysUntil(text: string | null | undefined, today: Date): number {
    const target = this.parse(text);
    if (!target) return Number.NaN;
    const base = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    return Math.round((new Date(target.getFullYear(), target.getMonth(), target.getDate(), 12).getTime() - base.getTime()) / DAY_MS);
  }

  private format(value: Date | string | null | undefined, pattern: string): string {
    if (value === null || value === undefined || value === '') return '';
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? '' : formatDate(date, pattern, 'en-US');
  }

  private parseWith(text: string, pattern: string, whole: boolean): Date | null {
    const order: string[] = [];
    let source = '';
    let last = 0;
    for (const match of pattern.matchAll(TOKEN)) {
      source += escapeRegex(pattern.slice(last, match.index));
      source += `(\\d{${WIDTH[match[0]]}})`;
      order.push(match[0]);
      last = match.index + match[0].length;
    }
    source += escapeRegex(pattern.slice(last));
    const found = new RegExp(`^${source}${whole ? '$' : ''}`).exec(text);
    if (!found) return null;

    const part = (token: string, fallback: number): number => {
      const at = order.indexOf(token);
      return at < 0 ? fallback : Number(found[at + 1]);
    };
    const year = part('yyyy', Number.NaN);
    const month = part('MM', Number.NaN);
    const day = part('dd', Number.NaN);
    if ([year, month, day].some(Number.isNaN)) return null;
    const date = new Date(year, month - 1, day, part('HH', 12), part('mm', 0), part('ss', 0));
    // Rechaza fechas que se desbordan (31/02) en lugar de corregirlas en silencio.
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
  }
}

function escapeRegex(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}
