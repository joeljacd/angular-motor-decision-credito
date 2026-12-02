import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER, of, throwError } from 'rxjs';
import { environment } from '@env/environment';
import { ActionMaster, ActionsApi } from '@core/api/actions.api';
import { MockApiError } from '@core/api/api-error';
import { ChangeRequestsApi } from '@core/api/change-requests.api';
import { provideAppConfig } from '@core/config/app-config';
import { ActionInUseError, ActionsRequests } from '@core/state/actions-requests';
import { ActionsStore } from '@core/state/actions.store';
import { ModalService } from '@shared/ui';
import { provideTestApp } from '../../../testing';
import { ActionFormData, ActionFormDialog, COMMENT_MAX, NAME_MAX } from './action-form-dialog';
import { ActionUsageDialog } from './action-usage-dialog';

// Origen: specs/004-acciones/spec.md (FR-005, FR-007, FR-008, FR-013) · tasks.md (T014)

const eca: ActionMaster = {
  code: 'E', name: 'ECA', severity: 20, color: 'yellow', stops: false, active: true, rowVersion: 1, updatedBy: 's', updatedAt: '', createdBy: 's', createdAt: '',
};
const manual: ActionMaster = { ...eca, code: 'M', name: 'REVISIÓN MANUAL', severity: 50, color: 'gray', active: false };

describe('ActionFormDialog', () => {
  let fixture: ComponentFixture<ActionFormDialog>;
  const close = vi.fn();
  const el = () => fixture.nativeElement as HTMLElement;
  /** Campos de texto en el orden del panel: código, nombre y severidad. */
  const inputs = () => Array.from(el().querySelectorAll<HTMLInputElement>('input:not([type="checkbox"])'));
  const boxes = () => Array.from(el().querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
  const commentBox = () => el().querySelector<HTMLTextAreaElement>('textarea')!;
  const colorSelect = () => el().querySelector<HTMLSelectElement>('select')!;
  const alerts = () => Array.from(el().querySelectorAll('[role="alert"]')).map((a) => a.textContent?.trim());
  const button = (text: string) => Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.includes(text))!;
  const type = (index: number, value: string) => {
    inputs()[index].value = value;
    inputs()[index].dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const toggle = (index: number) => {
    const box = boxes()[index];
    box.checked = !box.checked;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const pickColor = (label: string) => {
    const select = colorSelect();
    select.value = String(Array.from(select.options).findIndex((o) => o.textContent!.trim() === label));
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const writeComment = (value: string) => {
    commentBox().value = value;
    commentBox().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const send = () => {
    button('Crear solicitud de cambio').click();
    fixture.detectChanges();
  };

  const open = async (data: ActionFormData) => {
    close.mockReset();
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [...provideTestApp(), { provide: DialogRef, useValue: { close } }, { provide: DIALOG_DATA, useValue: data }] });
    TestBed.inject(ActionsStore).load();
    await vi.waitFor(() => expect(TestBed.inject(ActionsStore).loaded()).toBe(true));
    fixture = TestBed.createComponent(ActionFormDialog);
    fixture.detectChanges();
  };

  describe('alta', () => {
    beforeEach(() => open({ action: null }));

    it('como el prototipo: aviso de que no rige, código, nombre, severidad, color, «Detiene», «Activa», comentario y «Crear solicitud de cambio»', () => {
      expect(el().querySelector('.info')!.textContent).toContain('Este cambio no rige hasta que otro aprobador lo apruebe.');
      expect(el().textContent).toContain('Nueva acción');
      expect(inputs().length).toBe(3);
      expect(el().textContent).toContain('Severidad (única)');
      expect(el().textContent).toContain('Mayor severidad prevalece al combinar resultados.');
      expect(Array.from(colorSelect().options).map((o) => o.textContent!.trim())).toEqual(['Verde', 'Amarillo', 'Rojo', 'Gris']);
      expect(el().textContent).toContain('Detiene la evaluación');
      expect(el().textContent).toContain('Comentario para el aprobador');
      expect(commentBox().getAttribute('placeholder')).toBe('Motivo del cambio');
      expect(button('Crear solicitud de cambio')).toBeDefined();
      // «Activa» empieza marcada y «Detiene», no.
      expect(boxes().map((b) => b.checked)).toEqual([false, true]);
    });

    it('un alta válida pide CREATE con el valor del formulario y cierra devolviendo la solicitud (US2-1)', async () => {
      const spy = vi.spyOn(TestBed.inject(ActionsRequests), 'createAction');
      type(0, 'D');
      type(1, '  Revisión  ');
      type(2, '45');
      pickColor('Amarillo');
      toggle(0);
      writeComment('Lo pide el área de riesgo');
      send();
      await vi.waitFor(() => expect(close).toHaveBeenCalled());
      expect(spy).toHaveBeenCalledWith('D', { name: '  Revisión  ', severity: 45, color: 'yellow', stops: true, active: true }, 'Lo pide el área de riesgo');
      expect(close.mock.calls[0][0]).toMatchObject({ entityType: 'ACTION', entityKey: 'D', operation: 'CREATE' });
    });

    it('con el servicio guardando el comentario no avisa nada; apagado el parámetro, avisa debajo del campo', () => {
      expect(el().textContent).not.toContain('Por ahora el comentario no se guarda');
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          ...provideTestApp(),
          provideAppConfig({ ...environment, useMocks: true, features: { ...environment.features, requestComment: false } }),
          { provide: DialogRef, useValue: { close } },
          { provide: DIALOG_DATA, useValue: { action: null } },
        ],
      });
      fixture = TestBed.createComponent(ActionFormDialog);
      fixture.detectChanges();
      expect(el().textContent).toContain('Por ahora el comentario no se guarda: el servicio todavía no lo admite.');
    });

    it.each(['', 'ab1x-', 'ABCDEF', 'a', 'C D', 'Ñ'])('el código «%s» marca el error de formato y no crea nada', (value) => {
      const spy = vi.spyOn(TestBed.inject(ActionsRequests), 'createAction');
      type(0, value);
      type(1, 'Nueva');
      type(2, '70');
      send();
      expect(alerts()).toContain('Entre 1 y 5 caracteres: letras mayúsculas o dígitos');
      expect(spy).not.toHaveBeenCalled();
    });

    it.each(['A', 'AB12', 'A1B2C'])('el código «%s» es válido (1 a 5 letras mayúsculas o dígitos)', async (value) => {
      type(0, value);
      type(1, 'Nueva');
      type(2, '70');
      send();
      await vi.waitFor(() => expect(close).toHaveBeenCalled());
    });

    it('un código que ya existe marca «Ese código ya existe»', () => {
      const spy = vi.spyOn(TestBed.inject(ActionsRequests), 'createAction');
      type(0, 'C');
      type(1, 'Otra');
      type(2, '70');
      send();
      expect(alerts()).toContain('Ese código ya existe');
      expect(spy).not.toHaveBeenCalled();
    });

    it('el nombre es obligatorio y de hasta 100 caracteres', () => {
      const spy = vi.spyOn(TestBed.inject(ActionsRequests), 'createAction');
      type(0, 'D');
      type(2, '70');
      type(1, '   ');
      send();
      expect(alerts()).toContain('Obligatorio');
      type(1, 'x'.repeat(NAME_MAX + 1));
      send();
      expect(alerts()).toContain('Hasta 100 caracteres');
      expect(spy).not.toHaveBeenCalled();
    });

    it.each(['', '0', '-3', '1.5', '32768', 'abc', '100000'])('la severidad «%s» marca «Entero de 1 a 32 767» y no crea nada', (value) => {
      const spy = vi.spyOn(TestBed.inject(ActionsRequests), 'createAction');
      type(0, 'D');
      type(1, 'Nueva');
      type(2, value);
      send();
      expect(alerts()).toContain('Entero de 1 a 32 767');
      expect(spy).not.toHaveBeenCalled();
    });

    it('la severidad 32 767 es válida (el límite del servicio)', async () => {
      type(0, 'D');
      type(1, 'Nueva');
      type(2, '32767');
      send();
      await vi.waitFor(() => expect(close).toHaveBeenCalled());
    });

    it('una severidad que ya tiene otra acción marca «La severidad N ya está asignada a X» y no crea nada (US2-4)', () => {
      const spy = vi.spyOn(TestBed.inject(ActionsRequests), 'createAction');
      type(0, 'D');
      type(1, 'Nueva');
      type(2, '30');
      send();
      expect(alerts()).toContain('La severidad 30 ya está asignada a B');
      expect(spy).not.toHaveBeenCalled();
    });

    it('un comentario de más de 500 caracteres marca «Hasta 500 caracteres» y no crea nada', () => {
      const spy = vi.spyOn(TestBed.inject(ActionsRequests), 'createAction');
      type(0, 'D');
      type(1, 'Nueva');
      type(2, '70');
      writeComment('x'.repeat(COMMENT_MAX + 1));
      send();
      expect(alerts()).toContain('Hasta 500 caracteres');
      expect(spy).not.toHaveBeenCalled();
    });

    it('si el servicio responde BA-CRE-1220 lo marca en la severidad y el panel no se cierra (US2-4)', async () => {
      vi.spyOn(TestBed.inject(ChangeRequestsApi), 'create').mockReturnValue(
        throwError(() => new MockApiError(400, 'severidad', 'BA-CRE-1220', [{ field: 'severity' }])),
      );
      type(0, 'D');
      type(1, 'Nueva');
      type(2, '70');
      send();
      await vi.waitFor(() => expect(alerts()).toContain('Ya existe una acción con esa severidad.'));
      expect(close).not.toHaveBeenCalled();
    });

    it('si el servicio responde BA-CRE-1211 lo marca en el código', async () => {
      vi.spyOn(TestBed.inject(ChangeRequestsApi), 'create').mockReturnValue(
        throwError(() => new MockApiError(400, 'código', 'BA-CRE-1211', [{ field: 'entityKey' }])),
      );
      type(0, 'D');
      type(1, 'Nueva');
      type(2, '70');
      send();
      await vi.waitFor(() => expect(alerts()).toContain('Ya existe una acción con ese código.'));
    });

    it('si ya hay una solicitud pendiente (BA-CRE-3512) lo avisa como advertencia y no cierra (US2-6)', async () => {
      vi.spyOn(TestBed.inject(ChangeRequestsApi), 'create').mockReturnValue(throwError(() => new MockApiError(409, 'pendiente', 'BA-CRE-3512')));
      type(0, 'D');
      type(1, 'Nueva');
      type(2, '70');
      send();
      await vi.waitFor(() => expect(el().querySelector('.dup')!.textContent).toContain('Ya hay una solicitud pendiente sobre este elemento.'));
      expect(close).not.toHaveBeenCalled();
    });

    it('no envía dos veces mientras guarda', () => {
      const spy = vi.spyOn(TestBed.inject(ChangeRequestsApi), 'create').mockReturnValue(NEVER);
      type(0, 'D');
      type(1, 'Nueva');
      type(2, '70');
      send();
      send();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('«Cancelar» cierra sin crear nada', () => {
      const spy = vi.spyOn(TestBed.inject(ActionsRequests), 'createAction');
      button('Cancelar').click();
      expect(close).toHaveBeenCalledWith();
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('edición', () => {
    it('abre con los valores vigentes y el código bloqueado (US2-2)', async () => {
      await open({ action: eca });
      expect(el().textContent).toContain('E · ECA');
      expect(inputs()[0].disabled).toBe(true);
      expect(inputs().map((i) => i.value)).toEqual(['E', 'ECA', '20']);
      expect(colorSelect().options[colorSelect().selectedIndex].textContent!.trim()).toBe('Amarillo');
      expect(boxes().map((b) => b.checked)).toEqual([false, true]);
    });

    it('un cambio pide UPDATE con el valor completo y la severidad propia no cuenta como repetida', async () => {
      await open({ action: eca });
      const spy = vi.spyOn(TestBed.inject(ActionsRequests), 'updateAction');
      type(1, 'ECA 2');
      toggle(0);
      send();
      await vi.waitFor(() => expect(close).toHaveBeenCalled());
      expect(spy).toHaveBeenCalledWith(eca, { name: 'ECA 2', severity: 20, color: 'yellow', stops: true, active: true }, '');
      expect(close.mock.calls[0][0]).toMatchObject({ entityKey: 'E', operation: 'UPDATE' });
    });

    it('una acción inactiva se reactiva marcando «Activa» (UPDATE con active: true), sin consultar el uso (US2-7)', async () => {
      await open({ action: manual });
      expect(boxes()[1].checked).toBe(false);
      const usage = vi.spyOn(TestBed.inject(ActionsApi), 'usage');
      const spy = vi.spyOn(TestBed.inject(ActionsRequests), 'updateAction');
      toggle(1);
      send();
      await vi.waitFor(() => expect(close).toHaveBeenCalled());
      expect(spy).toHaveBeenCalledWith(manual, expect.objectContaining({ active: true }), '');
      expect(usage).not.toHaveBeenCalled();
    });

    it('quitar «Activa» de una acción en uso abre el aviso con la lista y el panel no se cierra (US3-3)', async () => {
      await open({ action: eca });
      const usage = [{ policyCode: 'PA-001A', result: 'PASS' as const, channelCode: '1', productCode: '1', flowVersion: 3, flowStatus: 'PUBLISHED' as const }];
      vi.spyOn(TestBed.inject(ActionsApi), 'usage').mockReturnValue(of(usage));
      const create = vi.spyOn(TestBed.inject(ChangeRequestsApi), 'create');
      const modal = vi.spyOn(TestBed.inject(ModalService), 'open').mockReturnValue({ closed: of(false) } as never);
      toggle(1);
      send();
      await vi.waitFor(() => expect(modal).toHaveBeenCalled());
      expect(modal.mock.calls[0][0]).toBe(ActionUsageDialog);
      expect(modal.mock.calls[0][1]!.data).toMatchObject({ mode: 'blocked', code: 'E', name: 'ECA', usage });
      expect(create).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
    });

    it('si el servicio igual rechaza con BA-CRE-4302 abre el aviso con las políticas del error', async () => {
      await open({ action: eca });
      vi.spyOn(TestBed.inject(ActionsApi), 'usage').mockReturnValue(of([]));
      vi.spyOn(TestBed.inject(ChangeRequestsApi), 'create').mockReturnValue(
        throwError(() => new MockApiError(422, 'en uso', 'BA-CRE-4302', [{ field: 'entityKey' }, { field: 'policies', code: 'PA-001A,PA-002' }])),
      );
      const modal = vi.spyOn(TestBed.inject(ModalService), 'open').mockReturnValue({ closed: of(false) } as never);
      toggle(1);
      send();
      await vi.waitFor(() => expect(modal).toHaveBeenCalled());
      expect(modal.mock.calls[0][1]!.data).toMatchObject({ mode: 'blocked', code: 'E', policies: ['PA-001A', 'PA-002'] });
      expect(close).not.toHaveBeenCalled();
    });

    it('ActionInUseError lleva la lista de uso', () => {
      const error = new ActionInUseError([]);
      expect(error.usage).toEqual([]);
      expect(error).toBeInstanceOf(Error);
    });
  });
});
