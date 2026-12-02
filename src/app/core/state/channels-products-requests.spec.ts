import { TestBed } from '@angular/core/testing';
import { firstValueFrom, throwError } from 'rxjs';
import { MockApiError } from '../api/api-error';
import { ChangeRequestsApi, NewChangeRequest } from '../api/change-requests.api';
import { MasterCode } from '../api/channels-products.api';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { provideTestApp } from '../../testing';
import { ChangeRequestsStore } from './change-requests.store';
import { ChannelsProductsRequests } from './channels-products-requests';
import { ChannelsProductsStore } from './channels-products.store';

// Origen: specs/003-canales-productos/spec.md (FR-006, FR-007, FR-008, FR-009, FR-012) · tasks.md (T014, T033, T038)

const code = (c: string, name: string, enabled = true): MasterCode => ({
  code: c, name, enabled, rowVersion: 1, updatedBy: 'system', updatedAt: '', createdBy: 'system', createdAt: '',
});

describe('ChannelsProductsRequests', () => {
  let service: ChannelsProductsRequests;
  let create: ReturnType<typeof vi.spyOn>;
  let toast: ReturnType<typeof vi.spyOn>;
  const sent = (): NewChangeRequest => create.mock.calls[0][0] as NewChangeRequest;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    service = TestBed.inject(ChannelsProductsRequests);
    create = vi.spyOn(TestBed.inject(ChangeRequestsApi), 'create');
    toast = vi.spyOn(TestBed.inject(ToastService), 'success');
  });

  describe('el cuerpo que viaja al servicio (research R-3)', () => {
    it('alta de canal: CREATE con { name, active: true } y la clave es el código; el nombre se recorta', async () => {
      await firstValueFrom(service.createCode('channel', '12', '  Corresponsal  '));
      expect(sent().entity).toEqual({ type: 'CHANNEL', key: '12', operation: 'CREATE', value: { name: 'Corresponsal', active: true } });
      expect(sent().comment).toBe('');
    });

    it('alta de producto: PRODUCT', async () => {
      await firstValueFrom(service.createCode('product', '7', 'Hipoteca'));
      expect(sent().entity).toEqual({ type: 'PRODUCT', key: '7', operation: 'CREATE', value: { name: 'Hipoteca', active: true } });
    });

    it('el comentario para el aprobador viaja en la solicitud (recortado) y, vacío, no viaja', async () => {
      await firstValueFrom(service.createCode('channel', '14', 'Con motivo', true, '  Lo pide el área de riesgo  '));
      expect(sent().entity).toEqual({ type: 'CHANNEL', key: '14', operation: 'CREATE', value: { name: 'Con motivo', active: true }, comment: 'Lo pide el área de riesgo' });
      expect(sent().comment).toBe('Lo pide el área de riesgo');
      create.mockClear();
      await firstValueFrom(service.updateCode('product', code('2', 'Consumo'), 'Consumo 2', true, 'Cambio de nombre comercial'));
      expect(sent().entity).toMatchObject({ operation: 'UPDATE', comment: 'Cambio de nombre comercial' });
      create.mockClear();
      await firstValueFrom(service.createCode('channel', '15', 'Sin motivo', true, '   '));
      expect(sent().entity).not.toHaveProperty('comment');
    });

    it('alta con «Habilitado» apagado: CREATE con { name, active: false }', async () => {
      await firstValueFrom(service.createCode('channel', '13', 'Piloto', false));
      expect(sent().entity).toEqual({ type: 'CHANNEL', key: '13', operation: 'CREATE', value: { name: 'Piloto', active: false } });
      expect(sent().proposed).toMatchObject({ Habilitado: 'No' });
    });

    it('edición: UPDATE con { name, active } y el nombre recortado', async () => {
      await firstValueFrom(service.updateCode('channel', code('4', 'Call Center', false), ' Contact Center ', false));
      expect(sent().entity).toEqual({ type: 'CHANNEL', key: '4', operation: 'UPDATE', value: { name: 'Contact Center', active: false } });
      expect(sent().current).toEqual({ Nombre: 'Call Center', Habilitado: 'No' });
      expect(sent().proposed).toEqual({ Nombre: 'Contact Center', Habilitado: 'No' });
    });

    it('edición que cambia «Habilitado» (con el mismo nombre): una sola solicitud UPDATE con active', async () => {
      await firstValueFrom(service.updateCode('product', code('3', 'Microcrédito', true), 'Microcrédito', false));
      expect(sent().entity).toEqual({ type: 'PRODUCT', key: '3', operation: 'UPDATE', value: { name: 'Microcrédito', active: false } });
      expect(sent().current).toMatchObject({ Habilitado: 'Sí' });
      expect(sent().proposed).toMatchObject({ Habilitado: 'No' });
    });

    it.each([
      [true, 'ENABLE'],
      [false, 'DISABLE'],
    ] as const)('habilitar=%s → %s, sin valor propuesto', async (enabled, operation) => {
      await firstValueFrom(service.setCodeEnabled('product', code('2', 'Consumo', !enabled), enabled));
      expect(sent().entity).toEqual({ type: 'PRODUCT', key: '2', operation });
    });

    it.each([
      ['none', 'CREATE', { active: true }],
      ['off', 'ENABLE', undefined],
      ['on', 'DISABLE', undefined],
    ] as const)('combinación %s → %s con la clave canal/producto', async (state, operation, value) => {
      await firstValueFrom(service.setCombo(code('1', 'Solicitudes Web'), code('3', 'Microcrédito'), state));
      expect(sent().entity).toEqual({ type: 'CHANNEL_PRODUCT', key: '1/3', operation, ...(value ? { value } : {}) });
    });

    it('no existe ninguna operación de eliminar (FR-009)', () => {
      const methods = Object.getOwnPropertyNames(ChannelsProductsRequests.prototype);
      expect(methods.filter((m) => /delete|remove|drop|baja/i.test(m))).toEqual([]);
    });
  });

  describe('tras crear', () => {
    it('avisa que no rige hasta su aprobación, con el número de solicitud', async () => {
      const created = await firstValueFrom(service.setCodeEnabled('channel', code('3', 'Banca Móvil'), false));
      expect(toast).toHaveBeenCalledWith(`Solicitud ${created.id} creada · no rige hasta su aprobación`);
    });

    it('vuelve a cargar las pendientes y no toca los listados vigentes', async () => {
      const lists = TestBed.inject(ChannelsProductsStore);
      lists.load();
      await vi.waitFor(() => expect(lists.loaded()).toBe(true));
      const before = [lists.channels(), lists.products(), lists.combos()];
      const requests = TestBed.inject(ChangeRequestsStore);
      const reload = vi.spyOn(requests, 'load');
      await firstValueFrom(service.setCodeEnabled('channel', code('3', 'Banca Móvil'), false));
      expect(reload).toHaveBeenCalledWith(true);
      expect(requests.pendingOf('CHANNEL', '3')).toBeDefined();
      expect([lists.channels(), lists.products(), lists.combos()]).toEqual(before);
    });
  });

  describe('ante un 409', () => {
    const conflict = (codeValue: string) => throwError(() => new MockApiError(409, 'conflicto', codeValue));

    it.each(['BA-CRE-3512', 'BA-CRE-3511'])('%s: vuelve a cargar listados y pendientes, relanza el error y no avisa éxito', async (codeValue) => {
      create.mockReturnValueOnce(conflict(codeValue));
      const lists = vi.spyOn(TestBed.inject(ChannelsProductsStore), 'load');
      const requests = vi.spyOn(TestBed.inject(ChangeRequestsStore), 'load');
      await expect(firstValueFrom(service.setCodeEnabled('channel', code('1', 'Web'), false))).rejects.toMatchObject({ status: 409, code: codeValue });
      expect(lists).toHaveBeenCalledWith(true);
      expect(requests).toHaveBeenCalledWith(true);
      expect(toast).not.toHaveBeenCalled();
    });

    it('otro error se relanza sin recargar nada', async () => {
      create.mockReturnValueOnce(throwError(() => new MockApiError(500, 'error')));
      const lists = vi.spyOn(TestBed.inject(ChannelsProductsStore), 'load');
      await expect(firstValueFrom(service.setCodeEnabled('channel', code('1', 'Web'), false))).rejects.toMatchObject({ status: 500 });
      expect(lists).not.toHaveBeenCalled();
    });
  });
});
