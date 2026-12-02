import { ComponentFixture, TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { ActionsApi } from '@core/api/actions.api';
import { MockApiError } from '@core/api/api-error';
import { ChangeRequestsApi } from '@core/api/change-requests.api';
import { AuthService } from '@core/auth';
import { ChangeRequestsStore } from '@core/state/change-requests.store';
import { ActionsStore } from '@core/state/actions.store';
import { SystemStatusStore } from '@core/state/system-status.store';
import { ModalService, ToastService } from '@shared/ui';
import { provideTestApp } from '../../../testing';
import { ActionFormDialog } from './action-form-dialog';
import { ActionUsageDialog } from './action-usage-dialog';
import { ActionsSection } from './actions-section';

// Origen: specs/004-acciones/spec.md (FR-001, FR-004, FR-006, FR-007, FR-008, FR-009, FR-010, FR-013, FR-014) · tasks.md (T012, T015, T017)

const USAGE = [{ policyCode: 'PA-001A', result: 'PASS' as const, channelCode: '1', productCode: '1', flowVersion: 3, flowStatus: 'PUBLISHED' as const }];

describe('ActionsSection', () => {
  let fixture: ComponentFixture<ActionsSection>;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const settle = async () => {
    await vi.waitFor(() => expect(TestBed.inject(ActionsStore).loaded()).toBe(true));
    fixture.detectChanges();
  };
  const row = (code: string) => Array.from(el().querySelectorAll('tbody tr')).find((tr) => tr.querySelector('.code')!.textContent!.trim() === code)!;
  const action = (code: string, label: string) => Array.from(row(code).querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.includes(label));
  const header = () => Array.from(el().querySelectorAll<HTMLButtonElement>('ui-page-header button')).find((b) => b.textContent!.includes('+ Acción'))!;

  const create = async (user = 'aperez') => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: provideTestApp() });
    await firstValueFrom(TestBed.inject(AuthService).login(user, 'x'));
    fixture = TestBed.createComponent(ActionsSection);
    fixture.detectChanges();
  };

  describe('Consultar (US1)', () => {
    it('muestra el encabezado y, mientras carga, un esqueleto anunciado en una región aria-live', async () => {
      await create();
      expect(text()).toContain('Acciones');
      expect(text()).toContain('Resultado que devuelve una política.');
      expect(el().querySelector('ui-table-skeleton')).not.toBeNull();
      expect(el().querySelector('[aria-live="polite"]')!.textContent).toContain('Cargando acciones…');
      await settle();
      expect(el().querySelector('ui-table-skeleton')).toBeNull();
    });

    it('muestra la tabla con las 5 acciones y el contador (US1-1, 1-2)', async () => {
      await create();
      await settle();
      expect(el().querySelectorAll('tbody tr').length).toBe(5);
      expect(el().querySelector('.count')!.textContent).toContain('5 registros vigentes');
    });

    it('una acción inactiva solo ofrece «Editar»; una activa, «Editar» y «Desactivar» (US1-3)', async () => {
      await create();
      await settle();
      expect(action('M', 'Editar')).toBeDefined();
      expect(action('M', 'Desactivar')).toBeUndefined();
      expect(action('C', 'Editar')).toBeDefined();
      expect(action('C', 'Desactivar')).toBeDefined();
    });

    it('si el servicio falla muestra un aviso con «Reintentar», no una pantalla rota, y reintentar carga (US1-6)', async () => {
      sessionStorage.clear();
      TestBed.configureTestingModule({ providers: provideTestApp() });
      await firstValueFrom(TestBed.inject(AuthService).login('aperez', 'x'));
      // El servicio falla en la primera carga (la de ngOnInit), por eso se prepara antes de crear la pantalla.
      const spy = vi.spyOn(TestBed.inject(ActionsApi), 'actions').mockReturnValueOnce(throwError(() => new Error('boom')));
      fixture = TestBed.createComponent(ActionsSection);
      fixture.detectChanges();
      await vi.waitFor(() => expect(TestBed.inject(ActionsStore).error()).toBe(true));
      fixture.detectChanges();
      expect(text()).toContain('No fue posible cargar las acciones.');
      expect(el().querySelector('table')).toBeNull();
      Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.includes('Reintentar'))!.click();
      await settle();
      expect(spy).toHaveBeenCalledTimes(2);
      expect(el().querySelectorAll('tbody tr').length).toBe(5);
    });

    it('la acción con solicitud pendiente muestra la marca y no ofrece otro cambio (US1-4)', async () => {
      await create();
      await firstValueFrom(
        TestBed.inject(ChangeRequestsApi).create({
          type: 'Acción', element: 'E · ECA', action: 'Cambio', current: {}, proposed: {}, comment: '', entity: { type: 'ACTION', key: 'E', operation: 'UPDATE' },
        }),
      );
      TestBed.inject(ChangeRequestsStore).load(true);
      await vi.waitFor(() => expect(TestBed.inject(ChangeRequestsStore).pendingOf('ACTION', 'E')).toBeDefined());
      await settle();
      expect(row('E').querySelector('ui-pending-mark')!.textContent).toContain('Cambio pendiente');
      expect(action('E', 'Editar')!.disabled).toBe(true);
      expect(action('E', 'Editar')!.getAttribute('title')).toBe('Hay una solicitud pendiente');
      expect(action('E', 'Desactivar')!.disabled).toBe(true);
      expect(action('C', 'Editar')!.disabled).toBe(false);
    });
  });

  describe('Permisos (FR-010)', () => {
    it('sin la capacidad *Solicitar* ve la tabla pero «+ Acción», «Editar» y «Desactivar» están deshabilitados con el motivo', async () => {
      await create('cruiz');
      await settle();
      expect(TestBed.inject(AuthService).me()!.canRequest).toBe(false);
      const buttons = [header(), action('C', 'Editar')!, action('C', 'Desactivar')!];
      expect(buttons.every((b) => b.disabled && b.getAttribute('title') === 'No tienes la capacidad Solicitar')).toBe(true);
      expect(text()).toContain('COBIS');
    });

    it('con la firma no disponible queda bloqueado con ese motivo', async () => {
      await create('aperez');
      TestBed.inject(SystemStatusStore).keyUnavailable.set(true);
      await settle();
      expect([header(), action('C', 'Editar')!].every((b) => b.disabled && b.getAttribute('title') === 'Firma no disponible')).toBe(true);
    });

    it('con la capacidad, todo está habilitado', async () => {
      await create('aperez');
      await settle();
      expect(header().disabled).toBe(false);
      expect(action('C', 'Editar')!.disabled).toBe(false);
    });
  });

  describe('Pedir cambios (US2, US3)', () => {
    let open: ReturnType<typeof vi.spyOn>;
    let toast: ReturnType<typeof vi.spyOn>;
    let createRequest: ReturnType<typeof vi.spyOn>;
    const answer = (value: boolean | undefined) => open.mockReturnValue({ closed: of(value) } as never);

    beforeEach(async () => {
      await create('aperez');
      await settle();
      open = vi.spyOn(TestBed.inject(ModalService), 'open').mockReturnValue({ closed: of(undefined) } as never);
      toast = vi.spyOn(TestBed.inject(ToastService), 'error');
      createRequest = vi.spyOn(TestBed.inject(ChangeRequestsApi), 'create');
    });

    it('«+ Acción» abre el panel lateral vacío', () => {
      header().click();
      expect(open).toHaveBeenCalledTimes(1);
      expect(open.mock.calls[0][0]).toBe(ActionFormDialog);
      expect(open.mock.calls[0][1]).toMatchObject({ data: { action: null }, side: 'right' });
    });

    it('«Editar» abre el panel lateral con la acción vigente', () => {
      action('E', 'Editar')!.click();
      expect(open.mock.calls[0][0]).toBe(ActionFormDialog);
      expect(open.mock.calls[0][1]).toMatchObject({ data: { action: expect.objectContaining({ code: 'E', name: 'ECA' }) }, side: 'right' });
    });

    it('«Desactivar» de una acción en uso muestra la lista y no crea nada (US3-2)', async () => {
      vi.spyOn(TestBed.inject(ActionsApi), 'usage').mockReturnValue(of(USAGE));
      action('C', 'Desactivar')!.click();
      await vi.waitFor(() => expect(open).toHaveBeenCalled());
      expect(open.mock.calls[0][0]).toBe(ActionUsageDialog);
      expect(open.mock.calls[0][1]!.data).toMatchObject({ mode: 'blocked', code: 'C', name: 'COBIS', usage: USAGE });
      expect(createRequest).not.toHaveBeenCalled();
    });

    it('«Desactivar» sin uso confirma y crea la solicitud DISABLE (US3-1)', async () => {
      vi.spyOn(TestBed.inject(ActionsApi), 'usage').mockReturnValue(of([]));
      answer(true);
      action('E', 'Desactivar')!.click();
      await vi.waitFor(() => expect(createRequest).toHaveBeenCalled());
      expect(open.mock.calls[0][1]!.data).toMatchObject({ mode: 'confirm', code: 'E' });
      expect(createRequest.mock.calls[0][0]).toMatchObject({ entity: { type: 'ACTION', key: 'E', operation: 'DISABLE' } });
    });

    it('si no se confirma, no crea nada', async () => {
      vi.spyOn(TestBed.inject(ActionsApi), 'usage').mockReturnValue(of([]));
      for (const value of [false, undefined]) {
        createRequest.mockClear();
        answer(value);
        action('E', 'Desactivar')!.click();
        await vi.waitFor(() => expect(open).toHaveBeenCalled());
        await Promise.resolve();
        expect(createRequest).not.toHaveBeenCalled();
      }
    });

    it('si la consulta de uso falla avisa y no crea nada (US3-5)', async () => {
      vi.spyOn(TestBed.inject(ActionsApi), 'usage').mockReturnValue(throwError(() => new MockApiError(403, 'sin permiso')));
      action('E', 'Desactivar')!.click();
      await vi.waitFor(() => expect(toast).toHaveBeenCalled());
      expect(String(toast.mock.calls[0][0])).toContain('No fue posible consultar dónde se usa la acción');
      expect(open).not.toHaveBeenCalled();
      expect(createRequest).not.toHaveBeenCalled();
    });

    it('si el servicio igual rechaza por uso (BA-CRE-4302) muestra el mismo aviso con las políticas del error', async () => {
      vi.spyOn(TestBed.inject(ActionsApi), 'usage').mockReturnValue(of([]));
      createRequest.mockReturnValue(throwError(() => new MockApiError(422, 'en uso', 'BA-CRE-4302', [{ field: 'policies', code: 'PA-001A,PA-002' }])));
      answer(true);
      action('E', 'Desactivar')!.click();
      await vi.waitFor(() => expect(open).toHaveBeenCalledTimes(2));
      expect(open.mock.calls[1][0]).toBe(ActionUsageDialog);
      expect(open.mock.calls[1][1]!.data).toMatchObject({ mode: 'blocked', code: 'E', policies: ['PA-001A', 'PA-002'] });
      expect(toast).not.toHaveBeenCalled();
    });

    it('ante una solicitud pendiente (BA-CRE-3512) avisa con su texto, sin el diálogo global', async () => {
      vi.spyOn(TestBed.inject(ActionsApi), 'usage').mockReturnValue(of([]));
      createRequest.mockReturnValue(throwError(() => new MockApiError(409, 'pendiente', 'BA-CRE-3512')));
      answer(true);
      action('E', 'Desactivar')!.click();
      await vi.waitFor(() => expect(toast).toHaveBeenCalled());
      expect(String(toast.mock.calls[0][0])).toBe('Ya hay una solicitud pendiente sobre este elemento.');
    });
  });
});
