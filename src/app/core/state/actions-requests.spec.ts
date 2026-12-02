import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { ActionMaster, ActionsApi } from '../api/actions.api';
import { MockApiError } from '../api/api-error';
import { ChangeRequest, ChangeRequestsApi, NewChangeRequest } from '../api/change-requests.api';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { provideTestApp } from '../../testing';
import { ActionInUseError, ActionsRequests, ActionValue } from './actions-requests';
import { ActionsStore } from './actions.store';
import { ChangeRequestsStore } from './change-requests.store';

// Origen: specs/004-acciones/spec.md (FR-006, FR-007, FR-008, FR-009, FR-014) · tasks.md (T010)

const action = (code: string, name: string, severity: number, active = true): ActionMaster => ({
  code, name, severity, color: 'green', stops: false, active, rowVersion: 1, updatedBy: 'system', updatedAt: '', createdBy: 'system', createdAt: '',
});
const VALUE: ActionValue = { name: '  Revisión  ', severity: 45, color: 'yellow', stops: true, active: true };

/** La solicitud que devuelve el servicio al crearla (los casos de uso/rechazo del simulador se prueban en mock-actions.spec). */
const CREATED: ChangeRequest = {
  id: 'SC-0001', type: 'Acción', element: 'E · ECA', action: 'Cambio', requester: 'aperez', date: '01/12/2026', expiresAt: '16/12/2026',
  status: 'pending', current: {}, proposed: {}, comment: '',
};

describe('ActionsRequests', () => {
  let service: ActionsRequests;
  let create: ReturnType<typeof vi.spyOn>;
  let toast: ReturnType<typeof vi.spyOn>;
  const sent = (): NewChangeRequest => create.mock.calls[0][0] as NewChangeRequest;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    service = TestBed.inject(ActionsRequests);
    create = vi.spyOn(TestBed.inject(ChangeRequestsApi), 'create').mockReturnValue(of(CREATED));
    toast = vi.spyOn(TestBed.inject(ToastService), 'success');
  });

  describe('el cuerpo que viaja al servicio (research R-4)', () => {
    it('alta: CREATE con el valor completo, el color como lo espera el servicio y el nombre recortado', async () => {
      await firstValueFrom(service.createAction('D', VALUE));
      expect(sent().entity).toEqual({
        type: 'ACTION', key: 'D', operation: 'CREATE',
        value: { name: 'Revisión', severity: 45, color: 'AMARILLO', stopsEvaluation: true, active: true },
      });
      expect(sent().comment).toBe('');
    });

    it('el comentario viaja recortado y, vacío, no viaja', async () => {
      await firstValueFrom(service.createAction('D', VALUE, '  Lo pide riesgo  '));
      expect(sent().entity).toMatchObject({ comment: 'Lo pide riesgo' });
      expect(sent().comment).toBe('Lo pide riesgo');
      create.mockClear();
      await firstValueFrom(service.createAction('F', VALUE, '   '));
      expect(sent().entity).not.toHaveProperty('comment');
    });

    it('cambio: UPDATE con el valor completo de la acción', async () => {
      await firstValueFrom(service.updateAction(action('E', 'ECA', 20), { ...VALUE, name: 'ECA 2', color: 'red', active: true }, 'motivo'));
      expect(sent().entity).toEqual({
        type: 'ACTION', key: 'E', operation: 'UPDATE',
        value: { name: 'ECA 2', severity: 45, color: 'ROJO', stopsEvaluation: true, active: true },
        comment: 'motivo',
      });
      expect(sent()).toMatchObject({ type: 'Acción', element: 'E · ECA', action: 'Cambio' });
    });

    it('reactivar una acción inactiva: UPDATE con active: true, sin consultar el uso', async () => {
      const usage = vi.spyOn(TestBed.inject(ActionsApi), 'usage');
      await firstValueFrom(service.updateAction(action('M', 'Revisión manual', 50, false), { ...VALUE, severity: 50, active: true }));
      expect(sent().entity).toMatchObject({ operation: 'UPDATE', value: { active: true } });
      expect(usage).not.toHaveBeenCalled();
    });

    it('desactivar con el botón: DISABLE sin valor', async () => {
      await firstValueFrom(service.disableAction(action('E', 'ECA', 20)));
      expect(sent().entity).toEqual({ type: 'ACTION', key: 'E', operation: 'DISABLE' });
      expect(sent()).toMatchObject({ element: 'E · ECA', action: 'Desactivar' });
    });
  });

  describe('desactivar desde «Editar» (control de uso, FR-008)', () => {
    it('con la acción en uso no crea nada y falla con ActionInUseError y las políticas', async () => {
      const usage = [{ policyCode: 'PA-001A', result: 'PASS' as const, channelCode: '1', productCode: '1', flowVersion: 3, flowStatus: 'PUBLISHED' as const }];
      vi.spyOn(TestBed.inject(ActionsApi), 'usage').mockReturnValue(of(usage));
      const error = await firstValueFrom(service.updateAction(action('C', 'COBIS', 10), { ...VALUE, active: false })).catch((e) => e);
      expect(error).toBeInstanceOf(ActionInUseError);
      expect((error as ActionInUseError).usage).toEqual(usage);
      expect(create).not.toHaveBeenCalled();
      expect(toast).not.toHaveBeenCalled();
    });

    it('sin uso crea la solicitud', async () => {
      vi.spyOn(TestBed.inject(ActionsApi), 'usage').mockReturnValue(of([]));
      await firstValueFrom(service.updateAction(action('E', 'ECA', 20), { ...VALUE, active: false }));
      expect(sent().entity).toMatchObject({ operation: 'UPDATE', value: { active: false } });
    });

    it('si la consulta falla, relanza el error y no crea nada', async () => {
      vi.spyOn(TestBed.inject(ActionsApi), 'usage').mockReturnValue(throwError(() => new MockApiError(403, 'sin permiso')));
      await expect(firstValueFrom(service.updateAction(action('E', 'ECA', 20), { ...VALUE, active: false }))).rejects.toMatchObject({ status: 403 });
      expect(create).not.toHaveBeenCalled();
    });
  });

  describe('después de crear', () => {
    it('avisa que no rige hasta su aprobación y recarga las pendientes (FR-014)', async () => {
      const reload = vi.spyOn(TestBed.inject(ChangeRequestsStore), 'load');
      const created = await firstValueFrom(service.createAction('D', VALUE));
      expect(toast).toHaveBeenCalledTimes(1);
      expect(String(toast.mock.calls[0][0])).toContain(created.id);
      expect(reload).toHaveBeenCalledWith(true);
    });

    it('ante un 409 recarga lista y pendientes y relanza el error', async () => {
      create.mockReturnValueOnce(throwError(() => new MockApiError(409, 'pendiente', 'BA-CRE-3512')));
      const lists = vi.spyOn(TestBed.inject(ActionsStore), 'load');
      const reload = vi.spyOn(TestBed.inject(ChangeRequestsStore), 'load');
      await expect(firstValueFrom(service.disableAction(action('E', 'ECA', 20)))).rejects.toMatchObject({ status: 409, code: 'BA-CRE-3512' });
      expect(lists).toHaveBeenCalledWith(true);
      expect(reload).toHaveBeenCalledWith(true);
      expect(toast).not.toHaveBeenCalled();
    });

    it('otros errores (400, 422) se relanzan sin recargar', async () => {
      create.mockReturnValueOnce(throwError(() => new MockApiError(400, 'severidad', 'BA-CRE-1220', [{ field: 'severity' }])));
      const lists = vi.spyOn(TestBed.inject(ActionsStore), 'load');
      await expect(firstValueFrom(service.createAction('D', VALUE))).rejects.toMatchObject({ status: 400 });
      expect(lists).not.toHaveBeenCalled();
    });

    it('usageOf consulta el uso de la acción', async () => {
      const list = await firstValueFrom(service.usageOf('C'));
      expect(Array.isArray(list)).toBe(true);
    });
  });
});
