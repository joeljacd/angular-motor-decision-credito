import { inject, Injectable } from '@angular/core';
import { catchError, Observable, switchMap, tap, throwError } from 'rxjs';
import { ActionColor, ActionMaster, ActionsApi, ActionUsage, toWireColor } from '../api/actions.api';
import { readApiError } from '../api/api-error';
import { ChangeRequest, NewChangeRequest } from '../api/change-requests.api';
import { I18nService } from '../i18n';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { ActionsStore } from './actions.store';
import { ChangeRequestsStore } from './change-requests.store';

// Origen: specs/004-acciones/spec.md (FR-006, FR-007, FR-008, FR-009, FR-014) · tasks.md (T010)

/** Lo que el formulario de una acción propone (sin el código, que es la clave). */
export interface ActionValue {
  name: string;
  severity: number;
  color: ActionColor;
  stops: boolean;
  active: boolean;
}

/** La acción está en uso: no se pide desactivarla. Lleva dónde se usa para mostrarlo (FR-008). */
export class ActionInUseError extends Error {
  constructor(readonly usage: ActionUsage[]) {
    super('La acción está en uso');
  }
}

const YES_NO = (value: boolean): string => (value ? 'Sí' : 'No');
const element = (e: { code: string; name: string }): string => `${e.code} · ${e.name}`;
/** El comentario viaja solo si tiene texto (sin espacios sobrantes). */
const withComment = (comment: string): { comment?: string } => (comment.trim() ? { comment: comment.trim() } : {});

/** El valor propuesto como lo espera el servicio: `{ name, severity, color, stopsEvaluation, active }` con el color en su forma de servicio. */
const wireValue = (v: ActionValue) => ({ name: v.name.trim(), severity: v.severity, color: toWireColor(v.color), stopsEvaluation: v.stops, active: v.active });

/** Los campos de texto de la solicitud (para la pantalla de solicitudes y los simuladores). */
const labels = (v: ActionValue): Record<string, string> => ({
  Nombre: v.name.trim(),
  Severidad: String(v.severity),
  Color: v.color,
  Detiene: YES_NO(v.stops),
  Activa: YES_NO(v.active),
});

/**
 * Crea las solicitudes de cambio de acciones. **Nada se aplica directo**: cada pedido es una solicitud que aprueba otra persona, y la lista vigente no cambia al
 * crearla. No existe operación de eliminar (FR-011) ni «activar» propia: una acción inactiva se reactiva con `updateAction` (`active: true`).
 */
@Injectable({ providedIn: 'root' })
export class ActionsRequests {
  private readonly api = inject(ActionsApi);
  private readonly requests = inject(ChangeRequestsStore);
  private readonly lists = inject(ActionsStore);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  /** Dónde se usa la acción (`GET /actions/{code}/usage`). Lista vacía = se puede desactivar. */
  usageOf(code: string): Observable<ActionUsage[]> {
    return this.api.usage(code);
  }

  /** Alta: `CREATE` con el valor completo. */
  createAction(code: string, value: ActionValue, comment = ''): Observable<ChangeRequest> {
    return this.submit({
      type: 'Acción',
      element: `${code} · ${value.name.trim()}`,
      action: 'Alta',
      current: {},
      proposed: { Código: code, ...labels(value) },
      comment: comment.trim(),
      entity: { type: 'ACTION', key: code, operation: 'CREATE', value: wireValue(value), ...withComment(comment) },
    });
  }

  /**
   * Cambio: `UPDATE` con el valor completo; cubre reactivar (`active: true`) y desactivar desde «Editar» (`active: false`). Al **desactivar una acción activa**
   * consulta antes el uso: si hay políticas, no crea nada y falla con `ActionInUseError`; si la consulta falla, relanza ese error (FR-008).
   */
  updateAction(action: ActionMaster, value: ActionValue, comment = ''): Observable<ChangeRequest> {
    const change = (): Observable<ChangeRequest> =>
      this.submit({
        type: 'Acción',
        element: element(action),
        action: 'Cambio',
        current: labels({ name: action.name, severity: action.severity, color: action.color, stops: action.stops, active: action.active }),
        proposed: labels(value),
        comment: comment.trim(),
        entity: { type: 'ACTION', key: action.code, operation: 'UPDATE', value: wireValue(value), ...withComment(comment) },
      });
    if (!(action.active && !value.active)) return change();
    return this.api.usage(action.code).pipe(switchMap((usage) => (usage.length ? throwError(() => new ActionInUseError(usage)) : change())));
  }

  /** Desactivar desde el botón: `DISABLE`, sin valor. Quien lo llama ya consultó el uso (`usageOf`) y confirmó. */
  disableAction(action: ActionMaster): Observable<ChangeRequest> {
    return this.submit({
      type: 'Acción',
      element: element(action),
      action: 'Desactivar',
      current: { Activa: 'Sí' },
      proposed: { Activa: 'No' },
      comment: '',
      entity: { type: 'ACTION', key: action.code, operation: 'DISABLE' },
    });
  }

  /**
   * Crea la solicitud, avisa que no rige hasta su aprobación y vuelve a cargar las pendientes. Ante un 409 (ya hay una pendiente, o el elemento cambió)
   * vuelve a cargar la lista y las pendientes y relanza el error para que quien pidió el cambio lo muestre.
   */
  private submit(change: NewChangeRequest): Observable<ChangeRequest> {
    return this.requests.create(change).pipe(
      tap((created) => {
        this.toast.success(this.i18n.t('act.created', { id: created.id }));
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
