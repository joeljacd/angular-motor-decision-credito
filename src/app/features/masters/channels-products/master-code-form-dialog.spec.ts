import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { firstValueFrom, NEVER, throwError } from 'rxjs';
import { environment } from '@env/environment';
import { MockApiError } from '@core/api/api-error';
import { provideAppConfig } from '@core/config/app-config';
import { ChangeRequestsApi } from '@core/api/change-requests.api';
import { MasterCode } from '@core/api/channels-products.api';
import { ChangeRequestsStore } from '@core/state/change-requests.store';
import { ChannelsProductsRequests } from '@core/state/channels-products-requests';
import { ChannelsProductsStore } from '@core/state/channels-products.store';
import { provideTestApp } from '../../../testing';
import { COMMENT_MAX, MasterCodeFormData, MasterCodeFormDialog, NAME_MAX } from './master-code-form-dialog';
import { ModalService } from '@shared/ui';
import { Component } from '@angular/core';

// Origen: specs/003-canales-productos/spec.md (FR-006, FR-007, FR-012) · tasks.md (T019, T033, T037, T038)

const web: MasterCode = {
  code: '1', name: 'Solicitudes Web', enabled: true, rowVersion: 1, updatedBy: 's', updatedAt: '', createdBy: 's', createdAt: '',
};

describe('MasterCodeFormDialog', () => {
  let fixture: ComponentFixture<MasterCodeFormDialog>;
  const close = vi.fn();
  const el = () => fixture.nativeElement as HTMLElement;
  /** Campos de texto (el checkbox «Habilitado» se consulta aparte). */
  const inputs = () => Array.from(el().querySelectorAll<HTMLInputElement>('input:not([type="checkbox"])'));
  const commentBox = () => el().querySelector<HTMLTextAreaElement>('textarea')!;
  const writeComment = (value: string) => {
    commentBox().value = value;
    commentBox().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const enabledBox = () => el().querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  const toggleEnabled = () => {
    const box = enabledBox();
    box.checked = !box.checked;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const alerts = () => Array.from(el().querySelectorAll('[role="alert"]')).map((a) => a.textContent?.trim());
  const button = (text: string) => Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.includes(text))!;
  const type = (index: number, value: string) => {
    inputs()[index].value = value;
    inputs()[index].dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const send = () => {
    button('Crear solicitud de cambio').click();
    fixture.detectChanges();
  };
  const saving = () => (fixture.componentInstance as unknown as { saving(): boolean }).saving();

  const open = async (data: MasterCodeFormData) => {
    close.mockReset();
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [...provideTestApp(), { provide: DialogRef, useValue: { close } }, { provide: DIALOG_DATA, useValue: data }] });
    TestBed.inject(ChannelsProductsStore).load();
    await vi.waitFor(() => expect(TestBed.inject(ChannelsProductsStore).loaded()).toBe(true));
    fixture = TestBed.createComponent(MasterCodeFormDialog);
    fixture.detectChanges();
  };

  describe('alta', () => {
    beforeEach(() => open({ kind: 'channel', entity: null }));

    it('como el prototipo: aviso de que no rige, código, nombre, «Habilitado» y «Crear solicitud de cambio»', () => {
      expect(el().querySelector('.info')!.textContent).toContain('Este cambio no rige hasta que otro aprobador lo apruebe.');
      expect(el().textContent).toContain('Habilitado');
      expect(enabledBox().checked).toBe(true);
      expect(button('Crear solicitud de cambio')).toBeDefined();
      expect(el().textContent).not.toContain('Enviar solicitud');
    });

    it('un alta con «Habilitado» apagado pide active: false', async () => {
      const spy = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'createCode');
      type(0, '13');
      type(1, 'Piloto');
      toggleEnabled();
      send();
      await vi.waitFor(() => expect(close).toHaveBeenCalled());
      expect(spy).toHaveBeenCalledWith('channel', '13', 'Piloto', false, '');
      expect(close.mock.calls[0][0]).toMatchObject({ entityType: 'CHANNEL', entityKey: '13', operation: 'CREATE' });
    });

    it('pide código, nombre, «Habilitado» y «Comentario para el aprobador»', () => {
      expect(el().textContent).toContain('Nuevo canal');
      expect(inputs().length).toBe(2);
      expect(el().textContent).toContain('Comentario para el aprobador');
      expect(commentBox().getAttribute('placeholder')).toBe('Motivo del cambio');
      expect(commentBox().rows).toBe(3);
      expect(el().textContent).toContain('1 a 4 dígitos');
    });

    it('con el servicio guardando el comentario (features.requestComment activo) no avisa nada debajo del campo', () => {
      expect(el().textContent).not.toContain('Por ahora el comentario no se guarda');
    });

    it('mientras el servicio no guarde el comentario (features.requestComment apagado) avisa debajo del campo', async () => {
      TestBed.resetTestingModule();
      close.mockReset();
      TestBed.configureTestingModule({
        providers: [
          ...provideTestApp(),
          provideAppConfig({ ...environment, useMocks: true, features: { ...environment.features, requestComment: false } }),
          { provide: DialogRef, useValue: { close } },
          { provide: DIALOG_DATA, useValue: { kind: 'channel', entity: null } },
        ],
      });
      fixture = TestBed.createComponent(MasterCodeFormDialog);
      fixture.detectChanges();
      expect(el().textContent).toContain('Por ahora el comentario no se guarda: el servicio todavía no lo admite.');
    });

    it('el comentario es opcional; lo escrito viaja a la solicitud', async () => {
      const spy = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'createCode');
      type(0, '16');
      type(1, 'Con motivo');
      writeComment('Lo pide el área de riesgo');
      send();
      await vi.waitFor(() => expect(close).toHaveBeenCalled());
      expect(spy).toHaveBeenCalledWith('channel', '16', 'Con motivo', true, 'Lo pide el área de riesgo');
    });

    it('un comentario de más de 500 caracteres marca «Máximo 500 caracteres» y no crea nada', () => {
      const spy = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'createCode');
      type(0, '17');
      type(1, 'Largo');
      writeComment('x'.repeat(COMMENT_MAX + 1));
      send();
      expect(alerts()).toEqual(['Máximo 500 caracteres']);
      expect(spy).not.toHaveBeenCalled();
    });

    it('un producto dice «Nuevo producto»', async () => {
      TestBed.resetTestingModule();
      await open({ kind: 'product', entity: null });
      expect(el().textContent).toContain('Nuevo producto');
    });

    it.each(['', 'ab', '12345', '1 2', '-1'])('el código «%s» marca «Código de 1 a 4 dígitos» y no crea nada', (value) => {
      const spy = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'createCode');
      type(0, value);
      type(1, 'Corresponsal');
      send();
      expect(alerts()).toContain('Código de 1 a 4 dígitos');
      expect(spy).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
    });

    it('un código que ya existe en la tabla marca «Ese código ya existe» y no crea nada', () => {
      const spy = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'createCode');
      type(0, '1');
      type(1, 'Otro');
      send();
      expect(alerts()).toEqual(['Ese código ya existe']);
      expect(spy).not.toHaveBeenCalled();
    });

    it('un código con una alta pendiente también marca «Ese código ya existe»', async () => {
      await firstValueFrom(
        TestBed.inject(ChangeRequestsApi).create({
          type: 'Canal', element: '77 Nuevo', action: 'Alta', current: {}, proposed: {}, comment: '',
          entity: { type: 'CHANNEL', key: '77', operation: 'CREATE', value: { name: 'Nuevo', active: true } },
        }),
      );
      const store = TestBed.inject(ChangeRequestsStore);
      store.load(true);
      await vi.waitFor(() => expect(store.pendingOf('CHANNEL', '77')).toBeDefined());
      type(0, '77');
      type(1, 'Otro');
      send();
      expect(alerts()).toEqual(['Ese código ya existe']);
    });

    it('la unicidad es por tabla: el código 6 existe como canal pero un producto con el 6 sí se puede pedir', async () => {
      TestBed.resetTestingModule();
      await open({ kind: 'product', entity: null });
      type(0, '6');
      type(1, 'Leasing');
      send();
      expect(alerts()).toEqual([]);
      await vi.waitFor(() => expect(close).toHaveBeenCalled());
    });

    it('nombre vacío o solo espacios → «Obligatorio»; de más de 100 caracteres → «Máximo 100 caracteres»; 100 exactos con espacios alrededor sí pasa', () => {
      const spy = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'createCode');
      type(0, '12');
      type(1, '   ');
      send();
      expect(alerts()).toEqual(['Obligatorio']);
      type(1, 'a'.repeat(NAME_MAX + 1));
      send();
      expect(alerts()).toEqual(['Máximo 100 caracteres']);
      expect(spy).not.toHaveBeenCalled();
      type(1, ` ${'a'.repeat(NAME_MAX)} `);
      send();
      expect(alerts()).toEqual([]);
      expect(spy).toHaveBeenCalledWith('channel', '12', ` ${'a'.repeat(NAME_MAX)} `, true, '');
    });

    it('con datos válidos crea la solicitud (no el canal) y cierra con ella', async () => {
      type(0, '12');
      type(1, 'Corresponsal');
      send();
      expect(saving()).toBe(true);
      await vi.waitFor(() => expect(close).toHaveBeenCalled());
      expect(close.mock.calls[0][0]).toMatchObject({ status: 'pending', entityType: 'CHANNEL', entityKey: '12', operation: 'CREATE' });
      expect(TestBed.inject(ChannelsProductsStore).channels().some((c) => c.code === '12')).toBe(false);
    });

    it('un segundo envío mientras se guarda se ignora; cancelar cierra sin resultado; Enter envía', async () => {
      const spy = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'createCode').mockReturnValue(NEVER);
      type(0, '12');
      type(1, 'Corresponsal');
      send();
      (fixture.componentInstance as unknown as { save(): void }).save();
      expect(spy).toHaveBeenCalledTimes(1);
      button('Cancelar').click();
      expect(close).toHaveBeenCalledWith();
    });

    it('Enter en el formulario envía', async () => {
      type(0, '12');
      type(1, 'Corresponsal');
      el().querySelector('form')!.dispatchEvent(new Event('submit'));
      await vi.waitFor(() => expect(close).toHaveBeenCalled());
    });

    describe('errores del servicio', () => {
      const failWith = (error: MockApiError) => vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'createCode').mockReturnValue(throwError(() => error));
      const fill = () => {
        type(0, '12');
        type(1, 'Corresponsal');
      };

      it('un 400 sobre el código (entityKey) se muestra junto al código', async () => {
        failWith(new MockApiError(400, 'x', 'BA-CRE-1201', [{ field: 'entityKey' }]));
        fill();
        send();
        await vi.waitFor(() => {
          fixture.detectChanges();
          expect(alerts()).toEqual(['Revisa los datos: el servicio rechazó un campo.']);
        });
        expect(inputs()[0].closest('ui-form-field')!.textContent).toContain('Revisa los datos');
        expect(inputs()[1].closest('ui-form-field')!.textContent).not.toContain('Revisa los datos');
        expect(saving()).toBe(false);
        expect(close).not.toHaveBeenCalled();
      });

      it('un 400 sobre el nombre se muestra junto al nombre', async () => {
        failWith(new MockApiError(400, 'x', 'BA-CRE-1201', [{ field: 'name' }]));
        fill();
        send();
        await vi.waitFor(() => {
          fixture.detectChanges();
          expect(inputs()[1].closest('ui-form-field')!.textContent).toContain('Revisa los datos');
        });
        expect(inputs()[0].closest('ui-form-field')!.textContent).not.toContain('Revisa los datos');
      });

      it('«ya hay una solicitud pendiente» (409 BA-CRE-3512) se muestra dentro del formulario', async () => {
        failWith(new MockApiError(409, 'x', 'BA-CRE-3512'));
        fill();
        send();
        await vi.waitFor(() => {
          fixture.detectChanges();
          expect(alerts()).toEqual(['Ya hay una solicitud pendiente sobre este elemento.']);
        });
        expect(el().querySelector('p.dup[role="alert"]')).not.toBeNull();
        expect(el().querySelector('p.err')).toBeNull();
        expect(close).not.toHaveBeenCalled();
      });

      it('otro error se muestra, permite reintentar y limpia el aviso al editar', async () => {
        failWith(new MockApiError(500, 'x'));
        fill();
        send();
        await vi.waitFor(() => {
          fixture.detectChanges();
          expect(el().textContent).toContain('No se pudo completar la operación');
        });
        expect(saving()).toBe(false);
        expect(close).not.toHaveBeenCalled();
        type(1, 'Corresponsal 2');
        expect(el().textContent).not.toContain('No se pudo completar la operación');
      });
    });
  });

  describe('edición', () => {
    beforeEach(() => open({ kind: 'channel', entity: web }));

    it('muestra el elemento como título, el código bloqueado y «Habilitado» con el valor vigente', () => {
      expect(el().querySelector('.title, h2')!.textContent).toContain('1 Solicitudes Web');
      expect(el().textContent).toContain('Canal');
      expect(inputs()[0].value).toBe('1');
      expect(inputs()[0].disabled).toBe(true);
      expect(inputs()[1].value).toBe('Solicitudes Web');
      expect(enabledBox().checked).toBe(true);
    });

    it('«Habilitado» arranca con el valor vigente también si está deshabilitado', async () => {
      TestBed.resetTestingModule();
      await open({ kind: 'channel', entity: { ...web, code: '4', name: 'Call Center', enabled: false } });
      expect(enabledBox().checked).toBe(false);
    });

    it('«Crear solicitud de cambio» pide un UPDATE con el nombre y «Habilitado», y cierra', async () => {
      const spy = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'updateCode');
      type(1, 'Solicitudes Web 2');
      send();
      await vi.waitFor(() => expect(close).toHaveBeenCalled());
      expect(spy).toHaveBeenCalledWith('channel', web, 'Solicitudes Web 2', true, '');
      expect(close.mock.calls[0][0]).toMatchObject({ entityType: 'CHANNEL', entityKey: '1', operation: 'UPDATE' });
    });

    it('cambiar solo «Habilitado» también crea una sola solicitud de cambio', async () => {
      const spy = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'updateCode');
      toggleEnabled();
      send();
      await vi.waitFor(() => expect(close).toHaveBeenCalled());
      expect(spy).toHaveBeenCalledWith('channel', web, 'Solicitudes Web', false, '');
    });

    it('un nombre vacío no se envía; el código existente no se reporta como duplicado al editar', () => {
      const spy = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'updateCode');
      type(1, '');
      send();
      expect(alerts()).toEqual(['Obligatorio']);
      expect(spy).not.toHaveBeenCalled();
    });
  });
});
