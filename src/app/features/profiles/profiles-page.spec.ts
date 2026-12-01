import { DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { ProfilesApi } from '@core/api/profiles.api';
import { AuthService } from '@core/auth';
import { ProfilesStore } from '@core/state/profiles.store';
import { SecurityHistoryStore } from '@core/state/security-history.store';
import { ModalService, ToastService } from '@shared/ui';
import { provideTestApp } from '../../testing';
import { ProfileFormDialog } from './profile-form-dialog';
import { ProfilesPage } from './profiles-page';

// Origen: specs/002-modulo-seguridad/spec.md (FR-005, FR-006, FR-016, US3-1, US3-3, US3-5, SC-004) · tasks.md (T031, T034)

describe('ProfilesPage', () => {
  let fixture: ComponentFixture<ProfilesPage>;
  let store: ProfilesStore;
  let modal: ModalService;
  let toast: ToastService;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const rows = () =>
    Array.from(el().querySelectorAll('ui-card table tbody tr')).filter(
      (r) => !r.closest('ui-change-log'),
    );
  const row = (code: string) =>
    rows().find((r) => r.querySelector('.mono')?.textContent?.trim() === code)!;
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
    fixture = TestBed.createComponent(ProfilesPage);
    render();
    await until(() => expect(rows().length).toBeGreaterThan(0));
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    store = TestBed.inject(ProfilesStore);
    modal = TestBed.inject(ModalService);
    toast = TestBed.inject(ToastService);
    store.clearFilters();
  });

  it('carga: estado de carga y luego los perfiles con roles, opciones, personas y estado', async () => {
    await firstValueFrom(TestBed.inject(AuthService).login('mfcevallos', 'x'));
    fixture = TestBed.createComponent(ProfilesPage);
    render();
    expect(el().querySelector('ui-table-skeleton')).not.toBeNull();
    await until(() => expect(rows().length).toBe(5));
    const admin = row('PRF-001');
    expect(admin.textContent).toContain('Solicitar');
    expect(admin.textContent).toContain('Administrar seguridad');
    expect(row('PRF-004').textContent).toContain('Sin roles');
    expect(row('PRF-005').textContent).toContain('Inactivo');
    expect(text()).toContain('Mostrando 5 perfiles');
  });

  it('filtra por código o nombre, módulo y estado; sin resultados ofrece limpiar', async () => {
    await open('mfcevallos');
    const component = fixture.componentInstance as unknown as {
      patch(c: object): void;
      apply(): void;
    };
    component.patch({ module: 'security' });
    component.apply();
    render();
    expect(rows().map((r) => r.querySelector('.mono')!.textContent!.trim())).toEqual(['PRF-001']);
    component.patch({ module: '', q: 'zzz' });
    component.apply();
    render();
    expect(rows().length).toBe(0);
    button(el().querySelector('ui-empty-state')!, 'Limpiar filtros')!.click();
    render();
    expect(rows().length).toBe(5);
  });

  it('error de carga: mensaje con «Reintentar»', async () => {
    await open('mfcevallos');
    vi.spyOn(TestBed.inject(ProfilesApi), 'list').mockReturnValueOnce(
      throwError(() => ({ status: 500 })),
    );
    store.load(true);
    await until(() => expect(text()).toContain('No se pudo cargar la información.'));
    button(el().querySelector('ui-empty-state')!, 'Reintentar')!.click();
    await until(() => expect(rows().length).toBe(5));
  });

  it('SC-004: sin cap.security.admin no existe ningún botón de cambio (agregar, editar, inactivar, activar)', async () => {
    await open('lmora');
    expect(button(el().querySelector('ui-page-header')!, 'Agregar perfil')).toBeUndefined();
    expect(rows().flatMap((r) => Array.from(r.querySelectorAll('button')))).toHaveLength(0);
  });

  it('no deja inactivar el perfil del único administrador (deshabilitado con el motivo)', async () => {
    await open('mfcevallos');
    const admin = button(row('PRF-001'), 'Inactivar')!;
    expect(admin.disabled).toBe(true);
    expect(admin.title).toContain('sin ningún administrador');
    expect(button(row('PRF-002'), 'Inactivar')!.disabled).toBe(false);
  });

  it('inactivar avisa a cuántas personas afecta; siguen asignadas pero sin acceso', async () => {
    await open('mfcevallos');
    const confirm = vi.spyOn(modal, 'confirm').mockResolvedValue(true);
    const success = vi.spyOn(toast, 'success');
    const members = store.byId().get(4)!.members.length;
    button(row('PRF-004'), 'Inactivar')!.click();
    await until(() => expect(store.byId().get(4)?.status).toBe('inactive'));
    expect(confirm.mock.calls[0][0].message).toContain(
      'persona(s) activa(s): siguen asignadas pero sin acceso',
    );
    expect(store.byId().get(4)?.members.length).toBe(members);
    expect(success).toHaveBeenCalledWith('Perfil inactivado');
    expect(button(row('PRF-004'), 'Activar')).toBeDefined();
  });

  it('activar con confirmación; cancelar no cambia nada; un error se muestra', async () => {
    await open('mfcevallos');
    vi.spyOn(modal, 'confirm').mockResolvedValueOnce(false).mockResolvedValue(true);
    button(row('PRF-005'), 'Activar')!.click();
    await Promise.resolve();
    expect(store.byId().get(5)?.status).toBe('inactive');
    button(row('PRF-005'), 'Activar')!.click();
    await until(() => expect(store.byId().get(5)?.status).toBe('active'));

    const error = vi.spyOn(toast, 'error');
    vi.spyOn(TestBed.inject(ProfilesApi), 'setStatus').mockReturnValueOnce(
      throwError(() => ({ status: 422, code: 'BA-SEC-LAST-APPROVER' })),
    );
    button(row('PRF-005'), 'Inactivar')!.click();
    await vi.waitFor(() =>
      expect(error).toHaveBeenCalledWith(
        'El motor quedaría sin ningún perfil activo con el rol «Aprobar».',
      ),
    );
  });

  it('una regla anticipada avisa sin pedir confirmación', async () => {
    await open('mfcevallos');
    const confirm = vi.spyOn(modal, 'confirm');
    const info = vi.spyOn(toast, 'info');
    await (fixture.componentInstance as unknown as { toggle(p: unknown): Promise<void> }).toggle(
      store.byId().get(1),
    );
    expect(info).toHaveBeenCalledWith(
      'El portal quedaría sin ningún administrador de seguridad activo.',
    );
    expect(confirm).not.toHaveBeenCalled();
  });

  it('«Agregar perfil» y «Editar» abren el formulario; al guardar se recarga el historial', async () => {
    await open('mfcevallos');
    const history = fixture.debugElement.injector.get(SecurityHistoryStore);
    const reload = vi.spyOn(history, 'load');
    const openSpy = vi
      .spyOn(modal, 'open')
      .mockReturnValue({ closed: of({ id: 1 }) } as unknown as DialogRef);
    button(el().querySelector('ui-page-header')!, 'Agregar perfil')!.click();
    button(row('PRF-002'), 'Editar')!.click();
    expect(openSpy.mock.calls.map((c) => c[0])).toEqual([ProfileFormDialog, ProfileFormDialog]);
    expect(openSpy.mock.calls[0][1]?.data).toEqual({ profile: null });
    expect(openSpy.mock.calls[1][1]?.data).toMatchObject({ profile: { id: 2 } });
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('pestaña «Historial»: cambios de perfiles con el nombre del perfil y filtro por perfil', async () => {
    await open('mfcevallos');
    Array.from(el().querySelectorAll<HTMLButtonElement>('ui-tabs button'))
      .find((b) => b.textContent?.includes('Historial'))!
      .click();
    await until(() => expect(el().querySelectorAll('ui-change-log tbody tr').length).toBe(2));
    expect(el().querySelector('ui-change-log')!.textContent).toContain('Aprobador');
    expect(el().querySelector('ui-change-log')!.textContent).toContain('Roles del motor');
    (fixture.componentInstance as unknown as { setHistoryKey(k: string): void }).setHistoryKey('2');
    await until(() => expect(el().querySelectorAll('ui-change-log tbody tr').length).toBe(1));
  });
});
