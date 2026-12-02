import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { MockApiError } from '../api-error';
import { ActionMaster, ActionsApi, ActionUsage } from '../actions.api';
import { ACTIONS, actionUsage } from './mock-actions-data';
import { MockBase } from './mock-apis';

// Origen: specs/004-acciones/spec.md (FR-001, FR-008) · tasks.md (T007)

/** Acciones simuladas y su uso. Lo vigente no cambia al pedir un cambio (como el servicio real). */
@Injectable()
export class MockActionsApi extends MockBase implements ActionsApi {
  actions(): Observable<ActionMaster[]> {
    return this.respond(() => [...ACTIONS].sort((a, b) => a.severity - b.severity));
  }

  usage(code: string): Observable<ActionUsage[]> {
    return this.respond(() => {
      if (!ACTIONS.some((a) => a.code === code)) throw new MockApiError(404, 'La acción no existe');
      return actionUsage(this.db, code);
    });
  }
}
