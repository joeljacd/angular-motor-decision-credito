import { DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { UsersApi } from '@core/api/users.api';
import { AuthService } from '@core/auth';
import { SecurityHistoryStore } from '@core/state/security-history.store';
import { UsersStore } from '@core/state/users.store';
import { ModalService, ToastService } from '@shared/ui';
import { provideTestApp } from '../../testing';
import { AddUserDialog } from './add-user-dialog';
import { EditUserDialog } from './edit-user-dialog';
import { UsersPage } from './users-page';

// Origen: specs/002-modulo-seguridad/spec.md (FR-003, FR-004, FR-006, FR-016, SC-004) · tasks.md (T018, T019, T023, T034)

describe('UsersPage', () => {
  let fixture: ComponentFixture<UsersPage>;
  let modal: ModalService;
  let toast: ToastService;
  let store: UsersStore;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const rows = () => Array.from(el().querySelectorAll('app-users-table tbody tr'));
  const row = (username: string) =>
    rows().find((r) => r.querySelector('.mono')?.textContent?.trim() === username)!;
  const button = (scope: Element, label: string) =>
    Array.from(scope.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(label),
    );
  const render = () => fixture.detectChanges();
  const until = (check: () => void) =>
    vi.waitFor(() => {
      render();
      check();
    });

  const open = async (username: string) => {
    sessionStorage.clear();
    await firstValueFrom(TestBed.inject(AuthService).login(username, 'x'));
    fixture = TestBed.createComponent(UsersPage);
    render();
    await until(() => expect(rows().length).toBeGreaterThan(0));
  };
  const filterText = (value: string) => {
    const input = el().querySelector('ui-filter-bar input') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    button(el(), 'Buscar')!.click();
    render();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    modal = TestBed.inject(ModalService);
    toast = TestBed.inject(ToastService);
    store = TestBed.inject(UsersStore);
    store.clearFilters();
  });

  it('carga: estado de carga y luego la tabla con los totales (pendientes, activos, inactivos)', async () => {
    await firstValueFrom(TestBed.inject(AuthService).login('mfcevallos', 'x'));
    fixture = TestBed.createComponent(UsersPage);
    render();
    expect(el().querySelector('ui-table-skeleton')).not.toBeNull();
    await until(() => expect(rows().length).toBe(10));
    const stats = el().querySelector('ui-stat-strip')!.textContent!;
    expect(stats).toContain('Pendientes');
    expect(stats).toContain('Activos');
    expect(stats).toContain('Inactivos');
    expect(text()).toContain(`${store.items().length} registros`);
  });

  it('busca sin tildes ni mayúsculas y muestra el contador', async () => {
    await open('mfcevallos');
    filterText('LUCIA');
    expect(rows().length).toBe(1);
    expect(text()).toContain('1 registros');
  });

  it('sin resultados: estado vacío con «Limpiar filtros» que restablece la lista', async () => {
    await open('mfcevallos');
    filterText('zzz');
    expect(rows().length).toBe(0);
    button(el().querySelector('ui-empty-state')!, 'Limpiar filtros')!.click();
    render();
    expect(rows().length).toBe(10);
  });

  it('error de carga: mensaje con «Reintentar» y sin datos viejos', async () => {
    await open('mfcevallos');
    const api = TestBed.inject(UsersApi);
    vi.spyOn(api, 'list').mockReturnValueOnce(throwError(() => ({ status: 500 })));
    store.load(true);
    await until(() => expect(text()).toContain('No se pudo cargar la información.'));
    expect(rows().length).toBe(0);
    button(el().querySelector('ui-empty-state')!, 'Reintentar')!.click();
    await until(() => expect(rows().length).toBe(10));
  });

  it('pagina y cambia el tamaño de página', async () => {
    await open('mfcevallos');
    (
      el().querySelector('ui-pagination button[aria-label="Siguiente"]') as HTMLButtonElement
    ).click();
    render();
    expect(store.page()).toBe(2);
    store.setSize(5);
    render();
    expect(rows().length).toBe(5);
  });

  it('SC-004: sin cap.security.admin no existe ningún botón de cambio (alta, editar, inactivar, reactivar)', async () => {
    await open('lmora');
    expect(button(el().querySelector('ui-page-header')!, 'Agregar usuario')).toBeUndefined();
    expect(el().querySelectorAll('app-users-table tbody button').length).toBe(0);
    store.setFilters({ q: '', profile: '', status: 'inactive' });
    render();
    expect(el().querySelectorAll('app-users-table tbody button').length).toBe(0);
  });

  it('el propio administrador no puede inactivarse (deshabilitado con el motivo)', async () => {
    await open('mfcevallos');
    const own = button(row('mfcevallos'), 'Inactivar')!;
    expect(own.disabled).toBe(true);
    expect(own.title).toContain('ti mismo');
    expect(button(row('lmora'), 'Inactivar')!.disabled).toBe(false);
  });

  it('inactivar con confirmación: cambia el estado, avisa y baja el contador', async () => {
    await open('mfcevallos');
    const confirm = vi.spyOn(modal, 'confirm').mockResolvedValue(true);
    const success = vi.spyOn(toast, 'success');
    const before = store.counts().active;
    button(row('lmora'), 'Inactivar')!.click();
    await until(() => expect(store.find('lmora')?.status).toBe('inactive'));
    expect(confirm.mock.calls[0][0]).toMatchObject({
      title: 'Inactivar a Luis Mora',
      tone: 'danger',
    });
    expect(success).toHaveBeenCalledWith('Usuario inactivado');
    expect(store.counts().active).toBe(before - 1);
  });

  it('reactivar con confirmación; cancelar no cambia nada', async () => {
    await open('mfcevallos');
    store.setFilters({ q: '', profile: '', status: 'inactive' });
    render();
    vi.spyOn(modal, 'confirm').mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    button(row('dandrade'), 'Reactivar')!.click();
    await Promise.resolve();
    expect(store.find('dandrade')?.status).toBe('inactive');
    button(row('dandrade'), 'Reactivar')!.click();
    await until(() => expect(store.find('dandrade')?.status).toBe('active'));
  });

  it('un fallo del servicio deja la fila como estaba y muestra el error', async () => {
    await open('mfcevallos');
    vi.spyOn(modal, 'confirm').mockResolvedValue(true);
    vi.spyOn(TestBed.inject(UsersApi), 'update').mockReturnValueOnce(
      throwError(() => ({ status: 500 })),
    );
    const error = vi.spyOn(toast, 'error');
    button(row('lmora'), 'Inactivar')!.click();
    await vi.waitFor(() =>
      expect(error).toHaveBeenCalledWith('No se pudo completar la operación. Intenta nuevamente.'),
    );
    expect(store.find('lmora')?.status).toBe('active');
  });

  it('una regla anticipada avisa sin pedir confirmación', async () => {
    await open('mfcevallos');
    const confirm = vi.spyOn(modal, 'confirm');
    const info = vi.spyOn(toast, 'info');
    (fixture.componentInstance as unknown as { toggle(u: unknown): Promise<void> }).toggle(
      store.find('mfcevallos'),
    );
    expect(info).toHaveBeenCalledWith('No puedes aplicarte este cambio a ti mismo.');
    expect(confirm).not.toHaveBeenCalled();
  });

  it('«Agregar usuario» y «Editar» abren sus diálogos; al guardar se recarga el historial', async () => {
    await open('mfcevallos');
    const history = fixture.debugElement.injector.get(SecurityHistoryStore);
    const reload = vi.spyOn(history, 'load');
    const openSpy = vi
      .spyOn(modal, 'open')
      .mockReturnValue({ closed: of({ username: 'x' }) } as unknown as DialogRef);
    button(el().querySelector('ui-page-header')!, 'Agregar usuario')!.click();
    expect(openSpy.mock.calls[0][0]).toBe(AddUserDialog);
    button(row('mfcevallos'), 'Editar')!.click();
    expect(openSpy.mock.calls[1][0]).toBe(EditUserDialog);
    expect(openSpy.mock.calls[1][1]?.data).toMatchObject({
      profileName: 'Administrador',
      blockedReason: 'sec.error.BA-SEC-SELF',
    });
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('pestaña «Historial»: muestra los cambios de personas y filtra por persona', async () => {
    await open('mfcevallos');
    const tab = Array.from(el().querySelectorAll<HTMLButtonElement>('ui-tabs button')).find((b) =>
      b.textContent?.includes('Historial'),
    )!;
    tab.click();
    await until(() =>
      expect(el().querySelectorAll('ui-change-log tbody tr').length).toBeGreaterThan(0),
    );
    expect(el().querySelector('ui-change-log')!.textContent).toContain('Sebastián Loor');
    const history = fixture.debugElement.injector.get(SecurityHistoryStore);
    const setKey = vi.spyOn(history, 'setKey');
    (fixture.componentInstance as unknown as { setHistoryKey(k: string): void }).setHistoryKey(
      'sloor',
    );
    expect(setKey).toHaveBeenCalledWith('sloor');
    await until(() => expect(el().querySelectorAll('ui-change-log tbody tr').length).toBe(1));
  });
});
