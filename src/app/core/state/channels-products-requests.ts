import { inject, Injectable } from '@angular/core';
import { catchError, Observable, tap, throwError } from 'rxjs';
import { readApiError } from '../api/api-error';
import { ChangeRequest, EntityChange, EntityType, NewChangeRequest } from '../api/change-requests.api';
import { CellState, comboKey, MasterCode } from '../api/channels-products.api';
import { I18nService } from '../i18n';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { ChangeRequestsStore } from './change-requests.store';
import { ChannelsProductsStore } from './channels-products.store';

// Origen: specs/003-canales-productos/spec.md (FR-006, FR-007, FR-008, FR-009, FR-012) · tasks.md (T014, T033, T038)

/** Canal o producto: comparten forma y se piden igual. */
export type MasterKind = 'channel' | 'product';

const ENTITY: Record<MasterKind, EntityType> = { channel: 'CHANNEL', product: 'PRODUCT' };
const LABEL: Record<MasterKind, string> = { channel: 'Canal', product: 'Producto' };
const YES_NO = (value: boolean): string => (value ? 'Sí' : 'No');
const element = (e: Pick<MasterCode, 'code' | 'name'>): string => `${e.code} ${e.name}`;
/** El comentario viaja solo si tiene texto (sin espacios sobrantes). */
const withComment = (comment: string): { comment?: string } => (comment.trim() ? { comment: comment.trim() } : {});

/**
 * Crea las solicitudes de cambio de canales, productos y combinaciones. **Nada se aplica directo**: cada pedido es una solicitud que aprueba otra persona,
 * y los listados vigentes no cambian al crearla. No existe operación de eliminar (FR-009): un canal o producto solo se deshabilita.
 *
 * El cuerpo que viaja al servicio es el de `entity` (research R-3); los campos de texto sirven a los simuladores y a la pantalla de solicitudes.
 */
@Injectable({ providedIn: 'root' })
export class ChannelsProductsRequests {
  private readonly requests = inject(ChangeRequestsStore);
  private readonly lists = inject(ChannelsProductsStore);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  /** Alta de un canal o un producto: `CREATE` con `{ name, active: enabled }` (`enabled` por defecto sí, como en el prototipo). */
  createCode(kind: MasterKind, code: string, name: string, enabled = true, comment = ''): Observable<ChangeRequest> {
    const clean = name.trim();
    return this.submit({
      type: LABEL[kind],
      element: `${code} ${clean}`,
      action: 'Alta',
      current: {},
      proposed: { Código: code, Nombre: clean, Habilitado: YES_NO(enabled) },
      comment: comment.trim(),
      entity: { type: ENTITY[kind], key: code, operation: 'CREATE', value: { name: clean, active: enabled }, ...withComment(comment) },
    });
  }

  /** Edición (modal «Editar»): `UPDATE` con `{ name, active: enabled }`; cambia el nombre, «Habilitado» o los dos en una sola solicitud. El código no se edita. */
  updateCode(kind: MasterKind, entity: MasterCode, name: string, enabled: boolean, comment = ''): Observable<ChangeRequest> {
    const clean = name.trim();
    return this.submit({
      type: LABEL[kind],
      element: element(entity),
      action: 'Cambio',
      current: { Nombre: entity.name, Habilitado: YES_NO(entity.enabled) },
      proposed: { Nombre: clean, Habilitado: YES_NO(enabled) },
      comment: comment.trim(),
      entity: { type: ENTITY[kind], key: entity.code, operation: 'UPDATE', value: { name: clean, active: enabled }, ...withComment(comment) },
    });
  }

  /** Habilitar o deshabilitar un canal o un producto: `ENABLE` / `DISABLE`, sin valor propuesto. */
  setCodeEnabled(kind: MasterKind, entity: MasterCode, enabled: boolean): Observable<ChangeRequest> {
    return this.submit({
      type: LABEL[kind],
      element: element(entity),
      action: enabled ? 'Habilitar' : 'Deshabilitar',
      current: { Habilitado: YES_NO(entity.enabled) },
      proposed: { Habilitado: YES_NO(enabled) },
      comment: '',
      entity: { type: ENTITY[kind], key: entity.code, operation: enabled ? 'ENABLE' : 'DISABLE' },
    });
  }

  /**
   * Cambio de una celda de la matriz según su estado: `none` (no existe) → alta de la combinación (`CREATE`, `{ active: true }`),
   * `off` (existe deshabilitada) → `ENABLE`, `on` (habilitada) → `DISABLE`. La clave es `canal/producto`.
   */
  setCombo(channel: MasterCode, product: MasterCode, state: CellState): Observable<ChangeRequest> {
    const enabling = state !== 'on';
    const operation: EntityChange['operation'] = state === 'none' ? 'CREATE' : enabling ? 'ENABLE' : 'DISABLE';
    const labels = { Canal: element(channel), Producto: element(product) };
    return this.submit({
      type: 'Canal–producto',
      element: `${element(channel)} / ${element(product)}`,
      action: operation === 'CREATE' ? 'Alta' : enabling ? 'Habilitar' : 'Deshabilitar',
      current: { ...labels, Habilitado: YES_NO(state === 'on') },
      proposed: { ...labels, Habilitado: YES_NO(enabling) },
      comment: '',
      entity: {
        type: 'CHANNEL_PRODUCT',
        key: comboKey(channel.code, product.code),
        operation,
        ...(operation === 'CREATE' ? { value: { active: true } } : {}),
      },
    });
  }

  /**
   * Crea la solicitud, avisa que no rige hasta su aprobación y vuelve a cargar las pendientes. Ante un 409 (ya hay una pendiente, o el elemento cambió)
   * vuelve a cargar listados y pendientes —el botón «Recargar» del diálogo global no lo haría— y relanza el error para que quien pidió el cambio lo muestre.
   */
  private submit(change: NewChangeRequest): Observable<ChangeRequest> {
    return this.requests.create(change).pipe(
      tap((created) => {
        this.toast.success(this.i18n.t('cp.created', { id: created.id }));
        this.requests.load(true);
      }),
      catchError((err: unknown) => {
        if (readApiError(err).status === 409) {
          this.lists.load(true);
          this.requests.load(true);
        }
        return throwError(() => err);
      }),
    );
  }
}
