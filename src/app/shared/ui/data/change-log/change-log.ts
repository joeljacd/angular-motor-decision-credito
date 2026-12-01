import { ChangeDetectionStrategy, Component, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TPipe } from '@core/i18n';
import { UiButton } from '../../button/button';
import { UiEmptyState } from '../../feedback/empty-state';
import { UiTableSkeleton } from '../../feedback/table-skeleton';
import { UiFormField } from '../../form/form-field';
import { UiInput } from '../../form/input';
import { UiPagination } from '../../navigation/pagination';

// Origen: specs/002-modulo-seguridad/spec.md (FR-016) · tasks.md (T015)

/** Una fila del registro de cambios; quien usa el componente traduce `subject` y `type`. */
export interface ChangeLogEntry {
  id: number | string;
  at: string;
  by: string;
  subject: string;
  type: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

/** Rango de fechas `yyyy-MM-dd` (vacío = sin límite). */
export interface ChangeLogRange {
  from: string;
  to: string;
}

/**
 * Registro de cambios de solo lectura: filtro de fechas, tabla (quién, cuándo, sobre qué, antes y después), paginación y
 * estados de carga, vacío y error. Genérico: no sabe de qué entidad son los cambios. Filtros extra por `<ng-content />`.
 *   <ui-change-log [items]="rows()" [total]="total()" [(page)]="page" [loading]="l()" [error]="e()" (rangeChange)="…" (retry)="…" />
 */
@Component({
  selector: 'ui-change-log',
  imports: [
    FormsModule,
    TPipe,
    UiButton,
    UiEmptyState,
    UiTableSkeleton,
    UiFormField,
    UiInput,
    UiPagination,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './change-log.scss',
  templateUrl: './change-log.html',
})
export class UiChangeLog {
  readonly items = input.required<ChangeLogEntry[]>();
  readonly total = input(0);
  readonly page = model(1);
  readonly pageSize = input(10);
  readonly loading = input(false);
  readonly error = input(false);

  readonly rangeChange = output<ChangeLogRange>();
  readonly retry = output<void>();

  protected readonly from = signal('');
  protected readonly to = signal('');

  protected setFrom(value: string): void {
    this.from.set(value ?? '');
    this.rangeChange.emit({ from: this.from(), to: this.to() });
  }

  protected setTo(value: string): void {
    this.to.set(value ?? '');
    this.rangeChange.emit({ from: this.from(), to: this.to() });
  }

  /** `{ a: 1, b: ['x','y'] }` → `["a: 1", "b: x, y"]`. */
  protected lines(values: Record<string, unknown> | null): string[] {
    if (!values) return [];
    return Object.entries(values).map(([key, value]) => `${key}: ${format(value)}`);
  }
}

function format(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (Array.isArray(value)) return value.length ? value.map(format).join(', ') : '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
