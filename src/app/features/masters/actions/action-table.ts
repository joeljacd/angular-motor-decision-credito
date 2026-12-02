import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal, TemplateRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActionColor, ActionMaster } from '@core/api/actions.api';
import { ChangeRequest } from '@core/api/change-requests.api';
import { I18nService, TPipe } from '@core/i18n';
import { normalizeText } from '@core/state/users.store';
import { UiButton, UiEmptyState, UiInput, UiOption, UiPagination, UiPendingMark, UiSelect, UiTag } from '@shared/ui';

// Origen: specs/004-acciones/spec.md (FR-002, FR-003, FR-009, FR-013) · tasks.md (T011)

/** Filas por página de la tabla (hay decenas de acciones). */
export const PAGE_SIZE = 10;

/** Colores de la tabla: fondo y texto de cada color de acción (tokens del tema). */
const COLORS: Record<ActionColor, { bg: string; fg: string }> = {
  green: { bg: 'var(--color-act-c)', fg: 'var(--color-act-c-fg)' },
  yellow: { bg: 'var(--color-act-e)', fg: 'var(--color-act-e-fg)' },
  red: { bg: 'var(--color-act-r)', fg: 'var(--color-act-r-fg)' },
  gray: { bg: 'var(--color-act-g)', fg: 'var(--color-act-g-fg)' },
};

/**
 * Acciones, como el prototipo: ACCIÓN (código en recuadro de color y nombre), severidad, color **con su nombre escrito** (nunca solo el color), si detiene la
 * evaluación y si está activa, con filtro compacto por texto (código o nombre, sin tildes ni mayúsculas) y por estado, «N registros vigentes», paginación con
 * «Mostrando a–b de n» y estados vacío y «sin resultados». Si la acción tiene una solicitud pendiente muestra la marca «Cambio pendiente · N»; las acciones de
 * cada fila las pone quien usa la tabla con la plantilla `rowActions`.
 *   <app-action-table [rows]="actions()" [pendingOf]="pendingOf" [rowActions]="actions" />
 */
@Component({
  selector: 'app-action-table',
  imports: [FormsModule, NgTemplateOutlet, TPipe, UiButton, UiEmptyState, UiInput, UiPagination, UiPendingMark, UiSelect, UiTag],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './action-table.scss',
  templateUrl: './action-table.html',
})
export class ActionTable {
  private readonly i18n = inject(I18nService);

  readonly rows = input.required<ActionMaster[]>();
  /** Solicitud pendiente de una acción (por su código), si existe. */
  readonly pendingOf = input<(code: string) => ChangeRequest | undefined>(() => undefined);
  /** Acciones de cada fila (`<ng-template let-row>`); sin plantilla, la columna solo muestra la marca de pendiente. */
  readonly rowActions = input<TemplateRef<{ $implicit: ActionMaster }> | null>(null);

  protected readonly query = signal('');
  protected readonly state = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = PAGE_SIZE;

  protected readonly stateOptions = computed<UiOption<string>[]>(() => [
    { value: '', label: this.i18n.t('act.filter.allStates') },
    { value: 'active', label: this.i18n.t('act.state.active') },
    { value: 'inactive', label: this.i18n.t('act.state.inactive') },
  ]);

  protected readonly filtered = computed(() => {
    const q = normalizeText(this.query().trim());
    const state = this.state();
    return this.rows()
      .filter((row) => (!q || normalizeText(row.code).includes(q) || normalizeText(row.name).includes(q)) && (!state || (state === 'active') === row.active))
      .sort((a, b) => a.severity - b.severity);
  });

  protected readonly pageRows = computed(() => this.filtered().slice((this.page() - 1) * PAGE_SIZE, this.page() * PAGE_SIZE));
  /** «Mostrando a–b de n»: primer y último elemento de la página actual. */
  protected readonly from = computed(() => (this.filtered().length ? (this.page() - 1) * PAGE_SIZE + 1 : 0));
  protected readonly to = computed(() => Math.min(this.page() * PAGE_SIZE, this.filtered().length));

  /** Un color que no sea verde, amarillo, rojo ni gris se pinta gris. */
  protected colorOf(color: ActionColor): { bg: string; fg: string } {
    return COLORS[color] ?? COLORS.gray;
  }

  protected colorLabel(color: ActionColor): string {
    return this.i18n.t(`act.color.${COLORS[color] ? color : 'gray'}`);
  }

  protected onQuery(value: string): void {
    this.query.set(value ?? '');
    this.page.set(1);
  }

  protected onState(value: string | null): void {
    this.state.set(value ?? '');
    this.page.set(1);
  }

  protected clear(): void {
    this.query.set('');
    this.state.set('');
    this.page.set(1);
  }
}
