import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ProfilesApi } from '@core/api/profiles.api';
import { AuthService } from '@core/auth';
import { ProfilesStore } from '@core/state/profiles.store';
import { UsersStore } from '@core/state/users.store';
import { ModalService, ToastService } from '@shared/ui';
import { provideTestApp } from '../../testing';
import { ProfileFormData, ProfileFormDialog } from './profile-form-dialog';

// Origen: specs/002-modulo-seguridad/spec.md (FR-005, FR-008, FR-012, FR-015, US3-2, US3-4, US3-6, US3-7, US3-8) · tasks.md (T030)

describe('ProfileFormDialog', () => {
  let fixture: ComponentFixture<ProfileFormDialog>;
  let profiles: ProfilesStore;
  let users: UsersStore;
  let api: ProfilesApi;
  let modal: ModalService;
  const close = vi.fn();
  const dialogData = {} as ProfileFormData;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const button = (label: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(label),
    )!;
  const field = (index: number) => el().querySelectorAll<HTMLInputElement>('form input')[index];
  const type = (index: number, value: string) => {
    field(index).value = value;
    field(index).dispatchEvent(new Event('input'));
  };
  const memberBox = (username: string) =>
    Array.from(el().querySelectorAll('app-profile-members-picker li'))
      .find((li) => li.textContent?.includes(`(${username})`))!
      .querySelector('input') as HTMLInputElement;
  const render = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const open = async (profileId: number | null) => {
    dialogData.profile = profileId === null ? null : profiles.byId().get(profileId)!;
    fixture = TestBed.createComponent(ProfileFormDialog);
    await render();
  };
  const reloadStores = async () => {
    profiles.load(true);
    users.load(true);
    await vi.waitFor(() => expect(profiles.loading() || users.loading()).toBe(false));
  };

  beforeEach(async () => {
    close.mockReset();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApp(),
        { provide: DialogRef, useValue: { close } },
        { provide: DIALOG_DATA, useValue: dialogData },
      ],
    });
    await firstValueFrom(TestBed.inject(AuthService).login('mfcevallos', 'x'));
    profiles = TestBed.inject(ProfilesStore);
    users = TestBed.inject(UsersStore);
    api = TestBed.inject(ProfilesApi);
    modal = TestBed.inject(ModalService);
    profiles.load();
    users.load();
    await vi.waitFor(() => expect(profiles.loaded() && users.loaded()).toBe(true));
  });

  it('nuevo: muestra datos, todos los módulos, los roles y las personas con casilla', async () => {
    await open(null);
    expect(text()).toContain('Agregar perfil');
    expect(el().querySelectorAll('app-profile-modules-picker fieldset').length).toBe(5);
    expect(el().querySelectorAll('app-profile-roles-picker input').length).toBe(3);
    expect(el().querySelectorAll('app-profile-members-picker li').length).toBe(
      users.items().length,
    );
    expect(button('Crear perfil')).toBeDefined();
  });

  it('código y nombre son obligatorios: no llama al servicio', async () => {
    const create = vi.spyOn(api, 'create');
    await open(null);
    button('Crear perfil').click();
    await render();
    expect(create).not.toHaveBeenCalled();
    expect(text()).toContain('Este campo es obligatorio.');
  });

  it('crear con personas: confirma el resumen (agrega y mueve) y cierra con el perfil', async () => {
    const confirm = vi.spyOn(modal, 'confirm').mockResolvedValue(true);
    const success = vi.spyOn(TestBed.inject(ToastService), 'success');
    await open(null);
    type(0, 'PRF-030');
    type(1, 'Cumplimiento');
    memberBox('cruiz').click();
    await render();
    expect(text()).toContain('Pierde «Solo consulta»');
    button('Crear perfil').click();
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
    expect(confirm.mock.calls[0][0].message).toBe(
      'Se agregan 1. Cambian de perfil: Carla Ruiz (Solo consulta).',
    );
    expect(close.mock.calls[0][0]).toMatchObject({
      code: 'PRF-030',
      name: 'Cumplimiento',
      members: ['cruiz'],
    });
    expect(success).toHaveBeenCalledWith('Perfil creado');
  });

  it('cancelar el resumen no guarda', async () => {
    vi.spyOn(modal, 'confirm').mockResolvedValue(false);
    const create = vi.spyOn(api, 'create');
    await open(null);
    type(0, 'PRF-031');
    type(1, 'Otro');
    memberBox('sloor').click();
    button('Crear perfil').click();
    await Promise.resolve();
    await Promise.resolve();
    expect(create).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it('código o nombre repetido: el error se muestra en cada campo', async () => {
    await open(null);
    type(0, 'prf-002');
    type(1, 'aprobador');
    button('Crear perfil').click();
    await vi.waitFor(async () => {
      await render();
      expect(el().querySelectorAll('ui-form-field .msg.error').length).toBe(2);
    });
    expect(el().querySelector('ui-form-field .msg.error')?.textContent).toContain(
      'Ya existe un perfil con este valor.',
    );
    expect(close).not.toHaveBeenCalled();
  });

  it('editar: título, aviso de personas activas y guardar sin cambios de personas no pide confirmación', async () => {
    const confirm = vi.spyOn(modal, 'confirm');
    await open(2);
    expect(text()).toContain('Editar perfil · Aprobador');
    expect(text()).toMatch(/Se aplica al instante a \d+ persona/);
    type(1, 'Aprobadores');
    button('Guardar y aplicar').click();
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
    expect(confirm).not.toHaveBeenCalled();
    expect(close.mock.calls[0][0]).toMatchObject({ id: 2, name: 'Aprobadores' });
  });

  it('quitar a alguien pide confirmar que queda sin perfil', async () => {
    const confirm = vi.spyOn(modal, 'confirm').mockResolvedValue(true);
    await open(4);
    memberBox('cruiz').click();
    button('Guardar y aplicar').click();
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
    expect(confirm.mock.calls[0][0].message).toBe('Se quitan 1 (quedan sin perfil y sin acceso).');
    expect(users.find('cruiz')?.profile ?? null).toBeNull();
  });

  it('la persona de la sesión no se puede quitar ni mover (casilla bloqueada)', async () => {
    await open(1);
    expect(memberBox('mfcevallos').disabled).toBe(true);
    expect(memberBox('lmora').disabled).toBe(false);
  });

  it('no deja quitar «Aprobar» al último perfil activo que lo tiene', async () => {
    await firstValueFrom(
      api.update(
        2,
        { ...profiles.byId().get(2)!, roles: ['request'] },
        profiles.byId().get(2)!.rowVersion,
      ),
    );
    await reloadStores();
    await open(1);
    const approve = el().querySelectorAll<HTMLInputElement>('app-profile-roles-picker input')[1];
    expect(approve.checked).toBe(true);
    expect(approve.disabled).toBe(true);
  });

  it('la regla se anticipa: quitar «Administrar seguridad» al único perfil administrador no llama al servicio', async () => {
    const update = vi.spyOn(api, 'update');
    await open(1);
    const admin = Array.from(el().querySelectorAll('app-profile-modules-picker ui-checkbox')).find(
      (c) => c.textContent?.includes('Administrar seguridad'),
    )!;
    (admin.querySelector('input') as HTMLInputElement).click();
    button('Guardar y aplicar').click();
    await render();
    expect(update).not.toHaveBeenCalled();
    expect(el().querySelector('ui-alert')?.textContent).toContain('sin ningún administrador');
  });

  it('conflicto 409: avisa y carga los datos actuales para reintentar', async () => {
    await open(4);
    const current = profiles.byId().get(4)!;
    await firstValueFrom(
      api.update(4, { ...current, name: 'Cambiado por otro' }, current.rowVersion),
    );
    type(1, 'Mío');
    button('Guardar y aplicar').click();
    await vi.waitFor(async () => {
      await render();
      expect(el().querySelector('ui-alert')?.textContent).toContain(
        'Otra persona cambió este registro',
      );
      expect(field(1).value).toBe('Cambiado por otro');
    });
    expect(close).not.toHaveBeenCalled();
  });
});
