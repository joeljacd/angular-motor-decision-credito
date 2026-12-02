import { EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree } from '@angular/router';
import { firstValueFrom, of, throwError } from 'rxjs';
import { MockApiError } from '@core/api/api-error';
import { ChangeRequestsApi } from '@core/api/change-requests.api';
import { ChannelsProductsRequests } from '@core/state/channels-products-requests';
import { ModalService, ToastService } from '@shared/ui';
import { ChangeConfirmDialog } from './change-confirm-dialog';
import { MasterCodeFormDialog } from './master-code-form-dialog';
import { routes } from '../../../app.routes';
import { ChannelsProductsApi } from '@core/api/channels-products.api';
import { AuthService } from '@core/auth';
import { permissionGuard } from '@core/auth/auth.guards';
import { ChangeRequestsStore } from '@core/state/change-requests.store';
import { ChannelsProductsStore } from '@core/state/channels-products.store';
import { SystemStatusStore } from '@core/state/system-status.store';
import { provideTestApp } from '../../../testing';
import { ChannelsProductsSection } from './channels-products-section';

// Origen: specs/003-canales-productos/spec.md (FR-002, FR-003, FR-005, FR-006, FR-009, FR-010, FR-011, FR-012, FR-014) · tasks.md (T018, T021, T022, T031)

describe('ChannelsProductsSection', () => {
  let fixture: ComponentFixture<ChannelsProductsSection>;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const settle = async () => {
    await vi.waitFor(() => expect(TestBed.inject(ChannelsProductsStore).loaded()).toBe(true));
    // Las versiones llegan después de los listados.
    await vi.waitFor(() => expect(TestBed.inject(ChannelsProductsStore).versions()).not.toBeNull());
    fixture.detectChanges();
  };
  const openTab = (label: string) => {
    Array.from(el().querySelectorAll<HTMLButtonElement>('ui-tabs button')).find((b) => b.textContent!.includes(label))!.click();
    fixture.detectChanges();
  };

  const create = async (user = 'aperez') => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: provideTestApp() });
    await firstValueFrom(TestBed.inject(AuthService).login(user, 'x'));
    fixture = TestBed.createComponent(ChannelsProductsSection);
    fixture.detectChanges();
  };

  describe('Consultar (US1)', () => {
    it('muestra el encabezado y, mientras carga, un esqueleto anunciado en una región aria-live', async () => {
      await create();
      expect(text()).toContain('Canales y productos');
      expect(el().querySelector('ui-table-skeleton')).not.toBeNull();
      const live = el().querySelector('[aria-live="polite"]')!;
      expect(live.textContent).toContain('Cargando canales y productos…');
      await settle();
      expect(el().querySelector('ui-table-skeleton')).toBeNull();
    });

    it('tres pestañas con su total: Canales, Productos y Canal–producto', async () => {
      await create();
      await settle();
      const store = TestBed.inject(ChannelsProductsStore);
      const tabs = Array.from(el().querySelectorAll('ui-tabs button')).map((b) => b.textContent!.replace(/\s+/g, ' ').trim());
      expect(tabs).toEqual([
        `Canales ${store.channels().length}`,
        `Productos ${store.products().length}`,
        `Canal–producto ${store.combos().length}`,
      ]);
    });

    it('empieza en Canales; cada pestaña muestra lo suyo y la elegida se conserva al recargar los datos', async () => {
      await create();
      await settle();
      expect(el().querySelector('app-master-code-table')).not.toBeNull();
      expect(text()).toContain('Solicitudes Web');

      openTab('Productos');
      expect(text()).toContain('Auto Plan');
      expect(text()).not.toContain('Solicitudes Web');

      openTab('Canal–producto');
      expect(el().querySelector('app-channel-product-matrix')).not.toBeNull();
      expect(el().querySelector('app-master-code-table')).toBeNull();

      TestBed.inject(ChannelsProductsStore).load(true);
      await settle();
      expect(el().querySelector('app-channel-product-matrix')).not.toBeNull();
    });

    it('si falla la carga muestra el error con «Reintentar» y ningún dato viejo; reintentar vuelve a cargar', async () => {
      await create();
      await settle();
      const api = TestBed.inject(ChannelsProductsApi);
      const failing = vi.spyOn(api, 'channels').mockReturnValue(throwError(() => ({ status: 500 })));
      TestBed.inject(ChannelsProductsStore).load(true);
      await vi.waitFor(() => expect(TestBed.inject(ChannelsProductsStore).error()).toBe(true));
      fixture.detectChanges();
      expect(text()).toContain('No fue posible cargar los canales y productos.');
      expect(text()).not.toContain('Solicitudes Web');
      expect(el().querySelector('table')).toBeNull();

      failing.mockRestore();
      Array.from(el().querySelectorAll('button')).find((b) => b.textContent!.includes('Reintentar'))!.click();
      await settle();
      expect(text()).toContain('Solicitudes Web');
    });

    /** Vuelve a abrir la sección con otro listado: primero deja terminar la carga en curso y vacía el almacén compartido. */
    const reopenWith = async (resource: 'channels' | 'products') => {
      await settle();
      vi.spyOn(TestBed.inject(ChannelsProductsApi), resource).mockReturnValue(of([]));
      fixture.destroy();
      TestBed.inject(ChannelsProductsStore).reset();
      fixture = TestBed.createComponent(ChannelsProductsSection);
      fixture.detectChanges();
      await settle();
    };

    it('sin canales muestra la invitación a pedir el primero (estado vacío)', async () => {
      await create();
      await reopenWith('channels');
      expect(text()).toContain('Aún no hay canales. Pide el primero con «+ Canal».');
    });

    it('sin canales o sin productos, la matriz muestra el estado vacío en lugar de una tabla', async () => {
      await create();
      await reopenWith('products');
      openTab('Canal–producto');
      expect(text()).toContain('Aún no hay canales y productos para combinar.');
      expect(el().querySelector('app-channel-product-matrix')).toBeNull();
    });

    it('al abrirse pide los listados y las solicitudes pendientes', async () => {
      TestBed.configureTestingModule({ providers: provideTestApp() });
      const lists = vi.spyOn(TestBed.inject(ChannelsProductsStore), 'load');
      const pending = vi.spyOn(TestBed.inject(ChangeRequestsStore), 'load');
      fixture = TestBed.createComponent(ChannelsProductsSection);
      fixture.detectChanges();
      expect(lists).toHaveBeenCalled();
      expect(pending).toHaveBeenCalled();
    });
  });

  describe('Solo lectura (FR-005)', () => {
    const matrixLock = async () => {
      await settle();
      openTab('Canal–producto');
      return Array.from(el().querySelectorAll<HTMLButtonElement>('button.switch'));
    };

    it('con la capacidad *Solicitar* y la firma disponible, las celdas libres se pueden cambiar', async () => {
      await create('aperez');
      const buttons = await matrixLock();
      expect(buttons.some((b) => !b.disabled)).toBe(true);
    });

    it('sin la capacidad *Solicitar* ve los datos pero todo queda bloqueado con el motivo', async () => {
      await create('cruiz'); // «Solo consulta»: sin rol de solicitar
      expect(TestBed.inject(AuthService).me()!.canRequest).toBe(false);
      const buttons = await matrixLock();
      expect(buttons.length).toBeGreaterThan(0);
      expect(buttons.every((b) => b.disabled && b.getAttribute('title') === 'No tienes la capacidad Solicitar')).toBe(true);
      expect(text()).toContain('Solicitudes Web');
    });

    it('con la firma no disponible queda bloqueado con ese motivo', async () => {
      await create('aperez');
      TestBed.inject(SystemStatusStore).keyUnavailable.set(true);
      const buttons = await matrixLock();
      expect(buttons.every((b) => b.disabled && b.getAttribute('title') === 'Firma no disponible')).toBe(true);
    });
  });

  describe('Permiso de la ruta (US1-7)', () => {
    const route = routes
      .flatMap((r) => r.children ?? [])
      .find((r) => r.path === 'masters')!
      .children!.find((r) => r.path === 'channels')!;
    const run = () =>
      runInInjectionContext(TestBed.inject(EnvironmentInjector), () =>
        permissionGuard({ data: route.data } as unknown as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
      );

    beforeEach(async () => {
      sessionStorage.clear();
      TestBed.configureTestingModule({ providers: provideTestApp() });
      await firstValueFrom(TestBed.inject(AuthService).login('aperez', 'x'));
    });

    it('/masters/channels exige la opción m-channels con el permissionGuard', () => {
      expect(route.data).toMatchObject({ option: 'm-channels' });
      expect(route.canActivate).toContain(permissionGuard);
    });

    it('con la opción entra; sin ella va a «sin permiso» (/403)', () => {
      expect(TestBed.inject(AuthService).can('m-channels')).toBe(true);
      expect(run()).toBe(true);
      vi.spyOn(TestBed.inject(AuthService), 'can').mockReturnValue(false);
      expect((run() as UrlTree).toString()).toBe('/403');
    });
  });

  describe('Pedir cambios (US2)', () => {
    let open: ReturnType<typeof vi.spyOn>;
    const answer = (value: boolean | undefined) => open.mockReturnValue({ closed: of(value) } as never);
    const row = (code: string) => Array.from(el().querySelectorAll('tbody tr')).find((tr) => tr.querySelector('td')!.textContent!.trim() === code)!;
    const action = (code: string, label: string) =>
      Array.from(row(code).querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.includes(label))!;
    const header = (label: string) => Array.from(el().querySelectorAll<HTMLButtonElement>('ui-page-header button')).find((b) => b.textContent!.includes(label));

    beforeEach(async () => {
      await create('aperez');
      await settle();
      open = vi.spyOn(TestBed.inject(ModalService), 'open').mockReturnValue({ closed: of(undefined) } as never);
    });

    /** Como `create`, pero el servicio no devuelve las versiones (`null`). */
    const createWithoutVersions = async () => {
      sessionStorage.clear();
      TestBed.configureTestingModule({ providers: provideTestApp() });
      vi.spyOn(TestBed.inject(ChannelsProductsApi), 'versionCounts').mockReturnValue(of(null));
      await firstValueFrom(TestBed.inject(AuthService).login('aperez', 'x'));
      fixture = TestBed.createComponent(ChannelsProductsSection);
      fixture.detectChanges();
      await vi.waitFor(() => expect(TestBed.inject(ChannelsProductsStore).loaded()).toBe(true));
      fixture.detectChanges();
      open = vi.spyOn(TestBed.inject(ModalService), 'open').mockReturnValue({ closed: of(undefined) } as never);
    };

    it('«+ Canal» abre el formulario de alta de un canal; en Productos, «+ Producto»; en la matriz no hay botón de alta', () => {
      header('+ Canal')!.click();
      expect(open).toHaveBeenLastCalledWith(MasterCodeFormDialog, expect.objectContaining({ data: { kind: 'channel', entity: null } }));
      openTab('Productos');
      header('+ Producto')!.click();
      expect(open).toHaveBeenLastCalledWith(MasterCodeFormDialog, expect.objectContaining({ data: { kind: 'product', entity: null } }));
      openTab('Canal–producto');
      expect(header('+ Canal')).toBeUndefined();
      expect(header('+ Producto')).toBeUndefined();
    });

    const labels = (code: string) => Array.from(row(code).querySelectorAll<HTMLButtonElement>('button')).map((b) => b.textContent!.trim());

    it('las acciones de cada fila siguen al prototipo según su estado y sus versiones', () => {
      expect(labels('1')).toEqual(['Editar', 'Solicitar deshabilitar']); // habilitado con versiones
      expect(labels('3')).toEqual(['Editar', 'Solicitar eliminar']); // habilitado sin versiones
      expect(labels('4')).toEqual(['Editar', 'Solicitar eliminar', 'Solicitar habilitar']); // deshabilitado sin versiones
    });

    it('en Productos pasa lo mismo: con versiones se deshabilita y sin versiones se ofrece eliminar', () => {
      openTab('Productos');
      expect(labels('2')).toEqual(['Editar', 'Solicitar deshabilitar']);
      expect(labels('3')).toEqual(['Editar', 'Solicitar eliminar']);
      expect(labels('5')).toEqual(['Editar', 'Solicitar eliminar', 'Solicitar habilitar']);
    });

    it('la columna «Versiones» muestra el número de cada canal', () => {
      const versions = (code: string) => row(code).querySelector('td.versions')!.textContent!.trim();
      expect([versions('1'), versions('2'), versions('3'), versions('6')]).toEqual(['2', '3', '0', '1']);
    });

    it('«Solicitar eliminar» abre el aviso «en construcción» y no crea ninguna solicitud', async () => {
      const changes = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'setCodeEnabled');
      const created = vi.spyOn(TestBed.inject(ChangeRequestsApi), 'create');
      action('3', 'Solicitar eliminar').click();
      expect(open).toHaveBeenLastCalledWith(
        ChangeConfirmDialog,
        expect.objectContaining({ data: expect.objectContaining({ title: '«Solicitar eliminar» está en construcción', notice: true }) }),
      );
      await Promise.resolve();
      expect(changes).not.toHaveBeenCalled();
      expect(created).not.toHaveBeenCalled();
    });

    it('si no se conocen las versiones (sin permiso de Flujos o error) la columna dice «—» y no se ofrece eliminar', async () => {
      TestBed.resetTestingModule();
      await createWithoutVersions();
      expect(row('3').querySelector('td.versions')!.textContent!.trim()).toBe('—');
      expect(labels('3')).toEqual(['Editar', 'Solicitar deshabilitar']);
      expect(labels('4')).toEqual(['Editar', 'Solicitar habilitar']);
    });

    it('«Editar» abre el formulario con ese canal', () => {
      action('1', 'Editar').click();
      expect(open).toHaveBeenLastCalledWith(
        MasterCodeFormDialog,
        expect.objectContaining({ data: expect.objectContaining({ kind: 'channel', entity: expect.objectContaining({ code: '1', name: 'Solicitudes Web' }) }) }),
      );
    });

    it('deshabilitar: confirma con el efecto al aprobarse, crea la solicitud, avisa y lo vigente no cambia', async () => {
      const changes = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'setCodeEnabled');
      const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
      answer(true);
      action('1', 'Solicitar deshabilitar').click();
      await vi.waitFor(() => expect(changes).toHaveBeenCalled());
      expect(open).toHaveBeenCalledWith(
        ChangeConfirmDialog,
        expect.objectContaining({
          data: { title: '¿Solicitar deshabilitar 1 Solicitudes Web?', body: 'Al aprobarse, el motor dejará de evaluar sus combinaciones.', tone: 'warning' },
        }),
      );
      expect(changes).toHaveBeenCalledWith('channel', expect.objectContaining({ code: '1' }), false);
      await vi.waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringMatching(/^Solicitud .+ creada · no rige hasta su aprobación$/)));
      // Lo vigente sigue igual (habilitado) y la fila muestra la marca de pendiente, con sus acciones bloqueadas.
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(row('1').querySelector('ui-pending-mark')).not.toBeNull();
      });
      expect(row('1').querySelector('ui-tag')!.textContent!.trim()).toBe('Sí');
      expect(action('1', 'Solicitar deshabilitar').disabled).toBe(true);
      expect(action('1', 'Solicitar deshabilitar').getAttribute('title')).toBe('Hay una solicitud pendiente');
    });

    it('habilitar un canal deshabilitado confirma como acción normal y crea la solicitud de habilitar', async () => {
      const changes = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'setCodeEnabled');
      answer(true);
      action('4', 'Solicitar habilitar').click();
      await vi.waitFor(() => expect(changes).toHaveBeenCalledWith('channel', expect.objectContaining({ code: '4' }), true));
      expect(open).toHaveBeenCalledWith(
        ChangeConfirmDialog,
        expect.objectContaining({ data: expect.objectContaining({ title: '¿Solicitar habilitar 4 Call Center?', tone: 'info' }) }),
      );
    });

    it('en Productos pide el cambio de un producto', async () => {
      const changes = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'setCodeEnabled');
      openTab('Productos');
      answer(true);
      action('2', 'Solicitar deshabilitar').click();
      await vi.waitFor(() => expect(changes).toHaveBeenCalledWith('product', expect.objectContaining({ code: '2' }), false));
    });

    it.each([false, undefined])('cancelar la confirmación (%s) no crea ninguna solicitud', async (value) => {
      const changes = vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'setCodeEnabled');
      answer(value);
      action('1', 'Solicitar deshabilitar').click();
      await vi.waitFor(() => expect(open).toHaveBeenCalledWith(ChangeConfirmDialog, expect.anything()));
      await Promise.resolve();
      expect(changes).not.toHaveBeenCalled();
    });

    it('un elemento con solicitud pendiente muestra la marca y sus acciones quedan bloqueadas con el motivo', async () => {
      await firstValueFrom(
        TestBed.inject(ChannelsProductsRequests).setCodeEnabled('channel', TestBed.inject(ChannelsProductsStore).channels()[1], false),
      );
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(row('2').querySelector('ui-pending-mark')).not.toBeNull();
      });
      for (const label of ['Editar', 'Solicitar deshabilitar']) {
        expect(action('2', label).disabled).toBe(true);
        expect(action('2', label).getAttribute('title')).toBe('Hay una solicitud pendiente');
      }
      expect(action('1', 'Editar').disabled).toBe(false);
    });

    it('ya hay una solicitud pendiente (BA-CRE-3512): aviso propio, sin el diálogo global', async () => {
      const error = vi.spyOn(TestBed.inject(ToastService), 'error');
      vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'setCodeEnabled').mockReturnValue(throwError(() => new MockApiError(409, 'x', 'BA-CRE-3512')));
      answer(true);
      action('1', 'Solicitar deshabilitar').click();
      await vi.waitFor(() => expect(error).toHaveBeenCalledWith('Ya hay una solicitud pendiente sobre este elemento.'));
    });

    it('otro error muestra el aviso genérico', async () => {
      const error = vi.spyOn(TestBed.inject(ToastService), 'error');
      vi.spyOn(TestBed.inject(ChannelsProductsRequests), 'setCodeEnabled').mockReturnValue(throwError(() => new MockApiError(500, 'x')));
      answer(true);
      action('1', 'Solicitar deshabilitar').click();
      await vi.waitFor(() => expect(error).toHaveBeenCalled());
      expect(error.mock.calls[0][0]).toContain('No se pudo completar la operación');
    });
  });

  describe('Sin la capacidad Solicitar (US2-9)', () => {
    it('ve los datos pero «+ Canal» y las acciones de cada fila quedan deshabilitadas con el motivo', async () => {
      await create('cruiz');
      await settle();
      const add = Array.from(el().querySelectorAll<HTMLButtonElement>('ui-page-header button')).find((b) => b.textContent!.includes('+ Canal'))!;
      expect(add.disabled).toBe(true);
      expect(add.getAttribute('title')).toBe('No tienes la capacidad Solicitar');
      const buttons = Array.from(el().querySelectorAll<HTMLButtonElement>('tbody .row-actions button'));
      expect(buttons.length).toBeGreaterThan(0);
      expect(buttons.every((b) => b.disabled && b.getAttribute('title') === 'No tienes la capacidad Solicitar')).toBe(true);
      expect(text()).toContain('Solicitudes Web');
    });

    it('con la firma no disponible el motivo es ese', async () => {
      await create('aperez');
      TestBed.inject(SystemStatusStore).keyUnavailable.set(true);
      await settle();
      const buttons = Array.from(el().querySelectorAll<HTMLButtonElement>('tbody .row-actions button'));
      expect(buttons.every((b) => b.disabled && b.getAttribute('title') === 'Firma no disponible')).toBe(true);
    });
  });

  describe('Pedir cambios de combinaciones (US3)', () => {
    let open: ReturnType<typeof vi.spyOn>;
    let createSpy: ReturnType<typeof vi.spyOn>;
    const answer = (value: boolean | undefined) => open.mockReturnValue({ closed: of(value) } as never);
    const cell = (channel: string, product: string) =>
      Array.from(el().querySelectorAll<HTMLButtonElement>('button.switch')).find((b) => b.getAttribute('aria-label')!.startsWith(`${channel} `) && b.getAttribute('aria-label')!.includes(` / ${product} `))!;
    const sentEntity = () => (createSpy.mock.calls[0][0] as { entity: unknown }).entity;

    beforeEach(async () => {
      await create('aperez');
      await settle();
      openTab('Canal–producto');
      open = vi.spyOn(TestBed.inject(ModalService), 'open').mockReturnValue({ closed: of(undefined) } as never);
      createSpy = vi.spyOn(TestBed.inject(ChangeRequestsApi), 'create');
    });
    it('una combinación que nunca existió: confirma y pide el alta de la combinación (CREATE)', async () => {
      expect(cell('1', '3').getAttribute('aria-checked')).toBe('false');
      answer(true);
      cell('1', '3').click();
      await vi.waitFor(() => expect(createSpy).toHaveBeenCalled());
      expect(open).toHaveBeenCalledWith(
        ChangeConfirmDialog,
        expect.objectContaining({
          data: { title: '¿Solicitar habilitar 1 Solicitudes Web / 3 Microcrédito?', body: 'La combinación quedará disponible para abrir borradores en Flujos.', tone: 'info' },
        }),
      );
      expect(sentEntity()).toEqual({ type: 'CHANNEL_PRODUCT', key: '1/3', operation: 'CREATE', value: { active: true } });
    });

    it('una combinación existente deshabilitada: pide habilitarla (ENABLE)', async () => {
      answer(true);
      cell('3', '1').click();
      await vi.waitFor(() => expect(createSpy).toHaveBeenCalled());
      expect(sentEntity()).toEqual({ type: 'CHANNEL_PRODUCT', key: '3/1', operation: 'ENABLE' });
    });

    it('una combinación habilitada: avisa que el motor dejará de evaluarla y pide deshabilitarla (DISABLE)', async () => {
      answer(true);
      cell('1', '1').click();
      await vi.waitFor(() => expect(createSpy).toHaveBeenCalled());
      expect(open).toHaveBeenCalledWith(
        ChangeConfirmDialog,
        expect.objectContaining({
          data: {
            title: '¿Solicitar deshabilitar 1 Solicitudes Web / 1 Auto Plan?',
            body: 'Si la combinación tiene una versión vigente, el motor dejará de evaluarla al aprobarse.',
            tone: 'warning',
          },
        }),
      );
      expect(sentEntity()).toEqual({ type: 'CHANNEL_PRODUCT', key: '1/1', operation: 'DISABLE' });
    });

    it('la celda sigue como estaba hasta la aprobación y muestra «Cambio pendiente», bloqueada', async () => {
      answer(true);
      cell('1', '3').click();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(cell('1', '3').parentElement!.querySelector('ui-pending-mark')).not.toBeNull();
      });
      expect(cell('1', '3').getAttribute('aria-checked')).toBe('false');
      expect(cell('1', '3').disabled).toBe(true);
      expect(cell('1', '3').getAttribute('title')).toBe('Hay una solicitud pendiente');
    });

    it.each([false, undefined])('cancelar la confirmación (%s) no crea ninguna solicitud', async (value) => {
      answer(value);
      cell('1', '3').click();
      await vi.waitFor(() => expect(open).toHaveBeenCalledWith(ChangeConfirmDialog, expect.anything()));
      await Promise.resolve();
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('las celdas de un canal o producto deshabilitado no se pueden pedir', () => {
      for (const [c, p] of [['4', '2'], ['1', '5']]) {
        expect(cell(c, p).disabled).toBe(true);
        cell(c, p).click();
      }
      expect(open).not.toHaveBeenCalledWith(ChangeConfirmDialog, expect.anything());
    });

    it('ya hay una solicitud pendiente (BA-CRE-3512): aviso propio', async () => {
      const error = vi.spyOn(TestBed.inject(ToastService), 'error');
      createSpy.mockReturnValueOnce(throwError(() => new MockApiError(409, 'x', 'BA-CRE-3512')));
      answer(true);
      cell('1', '3').click();
      await vi.waitFor(() => expect(error).toHaveBeenCalledWith('Ya hay una solicitud pendiente sobre este elemento.'));
    });

    it('sin la capacidad Solicitar todas las celdas están bloqueadas con el motivo', async () => {
      TestBed.resetTestingModule();
      await create('cruiz');
      await settle();
      openTab('Canal–producto');
      const buttons = Array.from(el().querySelectorAll<HTMLButtonElement>('button.switch'));
      expect(buttons.every((b) => b.disabled && b.getAttribute('title') === 'No tienes la capacidad Solicitar')).toBe(true);
    });
  });
});
