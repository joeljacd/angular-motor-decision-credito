import { DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { firstValueFrom, throwError } from 'rxjs';
import { UsersApi } from '@core/api/users.api';
import { AuthService } from '@core/auth';
import { UsersStore } from '@core/state/users.store';
import { ToastService } from '@shared/ui';
import { provideTestApp } from '../../testing';
import { AddUserDialog, EMAIL_MAX, USERNAME_MAX } from './add-user-dialog';

// Origen: specs/002-modulo-seguridad/spec.md (FR-008, FR-013, US2-6, US2-7) · tasks.md (T020, T039)

describe('AddUserDialog', () => {
  let fixture: ComponentFixture<AddUserDialog>;
  const close = vi.fn();
  const el = () => fixture.nativeElement as HTMLElement;
  const inputs = () => Array.from(el().querySelectorAll<HTMLInputElement>('input'));
  const button = (text: string) => Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.includes(text))!;
  const type = (index: number, value: string) => {
    inputs()[index].value = value;
    inputs()[index].dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const fill = (username: string, email: string) => {
    type(0, username);
    type(1, email);
  };
  const saving = () => (fixture.componentInstance as unknown as { saving(): boolean }).saving();
  const create = () => {
    button('Crear pre-alta').click();
    fixture.detectChanges();
  };
  const alerts = () => Array.from(el().querySelectorAll('[role="alert"]')).map((a) => a.textContent?.trim());

  beforeEach(async () => {
    close.mockReset();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [...provideTestApp(), { provide: DialogRef, useValue: { close } }],
    });
    await firstValueFrom(TestBed.inject(AuthService).login('mfcevallos', 'x'));
    fixture = TestBed.createComponent(AddUserDialog);
    fixture.detectChanges();
  });

  it('se crea con usuario y correo, sin búsqueda en el directorio ni selector de perfil', () => {
    expect(el().textContent).toContain('Agregar usuario (pre-alta)');
    expect(inputs().map((i) => i.type)).toEqual(['text', 'email']);
    expect(el().textContent).not.toContain('directorio');
    expect(el().querySelector('ui-select')).toBeNull();
    expect(el().textContent).toContain('El servicio de identidad no lo envía');
  });

  it('los dos campos son obligatorios: no llama al servicio', () => {
    const spy = vi.spyOn(TestBed.inject(UsersStore), 'create');
    create();
    expect(spy).not.toHaveBeenCalled();
    expect(alerts()).toEqual(['Este campo es obligatorio.', 'Este campo es obligatorio.']);
  });

  it('correo con formato inválido o campos demasiado largos se marcan', () => {
    const spy = vi.spyOn(TestBed.inject(UsersStore), 'create');
    fill('amolina', 'no-es-correo');
    create();
    expect(alerts()).toEqual(['Ingresa un correo válido.']);
    fill('x'.repeat(USERNAME_MAX + 1), 'ok@banco.test');
    create();
    expect(alerts()).toEqual([`Máximo ${USERNAME_MAX} caracteres.`]);
    const email = (fixture.componentInstance as unknown as { form: { controls: { email: { setValue(v: string): void; errors: unknown } } } }).form
      .controls.email;
    email.setValue(`${'a'.repeat(60)}@${`${'b'.repeat(60)}.`.repeat(4)}ec`);
    expect(email.errors).toMatchObject({ maxlength: { requiredLength: EMAIL_MAX } });
    expect(spy).not.toHaveBeenCalled();
  });

  it('crear deja a la persona pendiente, sin perfil y con su correo; avisa y cierra con ella (US2-6)', async () => {
    const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
    fill(' AMolina ', 'amolina@banco.test');
    create();
    expect(saving()).toBe(true);
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
    expect(close.mock.calls[0][0]).toMatchObject({ username: 'amolina', email: 'amolina@banco.test', status: 'pending', profile: null });
    expect(toast).toHaveBeenCalledWith('Usuario amolina agregado como pendiente');
  });

  it('usuario que ya tiene alta → «ya tiene alta» junto al usuario; cambiarlo limpia el aviso (US2-7)', async () => {
    fill('sloor', 'sloor@banco.test');
    create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el().textContent).toContain('Esta persona ya tiene alta en el portal.');
    });
    expect(close).not.toHaveBeenCalled();
    type(0, 'otro');
    expect(el().textContent).not.toContain('ya tiene alta');
  });

  it('un error de validación del servicio sobre el usuario se muestra junto al usuario', async () => {
    vi.spyOn(TestBed.inject(UsersApi), 'create').mockReturnValueOnce(
      throwError(() => ({ status: 422, code: 'BA-CRE-1201', details: [{ field: 'username' }] })),
    );
    fill('amolina', 'amolina@banco.test');
    create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el().textContent).toContain('Revisa los datos');
    });
  });

  it('otro error al crear se muestra, permite reintentar y no agrega a nadie', async () => {
    vi.spyOn(TestBed.inject(UsersApi), 'create').mockReturnValueOnce(throwError(() => ({ status: 500 })));
    fill('amolina', 'amolina@banco.test');
    create();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el().textContent).toContain('No se pudo completar la operación');
    });
    expect(saving()).toBe(false);
    expect(close).not.toHaveBeenCalled();
    expect(TestBed.inject(UsersStore).find('amolina')).toBeUndefined();
  });

  it('un segundo envío mientras se guarda se ignora; cancelar cierra sin resultado', () => {
    const spy = vi.spyOn(TestBed.inject(UsersStore), 'create');
    fill('amolina', 'amolina@banco.test');
    create();
    (fixture.componentInstance as unknown as { save(): void }).save();
    expect(spy).toHaveBeenCalledTimes(1);
    button('Cancelar').click();
    expect(close).toHaveBeenCalledWith();
  });

  it('Enter en el formulario envía', async () => {
    fill('amolina', 'amolina@banco.test');
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
  });
});
