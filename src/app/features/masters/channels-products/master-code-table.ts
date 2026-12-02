import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal, TemplateRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChangeRequest } from '@core/api/change-requests.api';
import { MasterCode } from '@core/api/channels-products.api';
import { I18nService, TPipe } from '@core/i18n';
import { MasterKind } from '@core/state/channels-products-requests';
import { normalizeText } from '@core/state/users.store';
import { UiButton, UiEmptyState, UiInput, UiOption, UiPagination, UiPendingMark, UiSelect, UiTag } from '@shared/ui';

// Origen: specs/003-canales-productos/spec.md (FR-003, FR-009, FR-010, FR-014) · tasks.md (T016, T032, T038)

/** Filas por página de la tabla (hay decenas de canales y productos). */
export const PAGE_SIZE = 10;

/**
 * Canales o productos (misma forma), como el prototipo: código, nombre, habilitado y **versiones** (número o «—» si no se conoce), con filtro compacto por
 * texto (código o nombre, sin tildes ni mayúsculas) y por estado, «N registros vigentes», paginación con «Mostrando a–b de n» y estados vacío y «sin
 * resultados». Si el elemento tiene una solicitud pendiente muestra la marca «Cambio pendiente · N»; las acciones de cada fila las pone quien usa la
 * tabla con la plantilla `rowActions`.
 *   <app-master-code-table [rows]="channels()" kind="channel" [pendingOf]="pendingOf" [rowActions]="actions" />
 */
@Component({
  selector: 'app-master-code-table',
  imports: [FormsModule, NgTemplateOutlet, TPipe, UiButton, UiEmptyState, UiInput, UiPagination, UiPendingMark, UiSelect, UiTag],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './master-code-table.scss',
  templateUrl: './master-code-table.html',
})
export class MasterCodeTable {
  private readonly i18n = inject(I18nService);

  readonly rows = input.required<MasterCode[]>();
  readonly kind = input<MasterKind>('channel');
  /** Solicitud pendiente de un elemento (por su código), si existe. */
  readonly pendingOf = input<(code: string) => ChangeRequest | undefined>(() => undefined);
  /** Versiones de flujo de un elemento (por su código); `null` si no se conocen: se muestra «—». */
  readonly versionOf = input<(code: string) => number | null>(() => null);
  /** Acciones de cada fila (`<ng-template let-row>`); sin plantilla, la columna solo muestra la marca de pendiente. */
  readonly rowActions = input<TemplateRef<{ $implicit: MasterCode }> | null>(null);

  protected readonly query = signal('');
  protected readonly state = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = PAGE_SIZE;

  protected readonly stateOptions = computed<UiOption<string>[]>(() => [
    { value: '', label: this.i18n.t('cp.filter.allStates') },
    { value: 'enabled', label: this.i18n.t('cp.state.enabled') },
    { value: 'disabled', label: this.i18n.t('cp.state.disabled') },
  ]);

  protected readonly filtered = computed(() => {
    const q = normalizeText(this.query().trim());
    const state = this.state();
    return this.rows().filter(
      (row) =>
        (!q || normalizeText(row.code).includes(q) || normalizeText(row.name).includes(q)) &&
        (!state || (state === 'enabled') === row.enabled),
    );
  });

  protected readonly pageRows = computed(() => this.filtered().slice((this.page() - 1) * PAGE_SIZE, this.page() * PAGE_SIZE));
  protected readonly filtering = computed(() => !!this.query().trim() || !!this.state());
  /** «Mostrando a–b de n»: primer y último elemento de la página actual. */
  protected readonly from = computed(() => (this.filtered().length ? (this.page() - 1) * PAGE_SIZE + 1 : 0));
  protected readonly to = computed(() => Math.min(this.page() * PAGE_SIZE, this.filtered().length));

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
