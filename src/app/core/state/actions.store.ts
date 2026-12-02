import { inject, Injectable, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { ActionMaster, ActionsApi } from '../api/actions.api';

// Origen: specs/004-acciones/spec.md (FR-001, FR-002, FR-004, FR-005) · tasks.md (T009)

/** Acciones vigentes. Solo lectura: los cambios son solicitudes (`ActionsRequests`). */
@Injectable({ providedIn: 'root' })
export class ActionsStore {
  private readonly api = inject(ActionsApi);

  private readonly _actions = signal<ActionMaster[]>([]);
  private readonly _loading = signal(false);
  private readonly _loaded = signal(false);
  private readonly _error = signal(false);

  readonly actions = this._actions.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly loaded = this._loaded.asReadonly();
  readonly error = this._error.asReadonly();

  /** La acción con ese código, si existe. */
  byCode(code: string): ActionMaster | undefined {
    return this._actions().find((a) => a.code === code);
  }

  /** La acción que ya usa esa severidad (distinta de `exceptCode`), si hay una: la severidad es única. */
  severityOwner(severity: number, exceptCode?: string): ActionMaster | undefined {
    return this._actions().find((a) => a.severity === severity && a.code !== exceptCode);
  }

  /** Trae la lista (todas las páginas). Un error deja la lista vacía y `error` en `true`; se reintenta con `load(true)`. */
  load(force = false): void {
    if (this._loading() || (this._loaded() && !force)) return;
    this._loading.set(true);
    this._error.set(false);
    this.api
      .actions()
      .pipe(finalize(() => this._loading.set(false)))
      .subscribe({
        next: (actions) => {
          this._actions.set(actions);
          this._loaded.set(true);
        },
        error: () => {
          this._actions.set([]);
          this._loaded.set(false);
          this._error.set(true);
        },
      });
  }

  reset(): void {
    this._actions.set([]);
    this._loaded.set(false);
    this._error.set(false);
  }
}
