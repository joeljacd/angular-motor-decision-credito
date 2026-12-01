import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { firstValueFrom, throwError } from 'rxjs';
import { UsersApi } from '@core/api/users.api';
import { AuthService } from '@core/auth';
import { UsersStore } from '@core/state/users.store';
import { provideTestApp } from '../../testing';
import { EditUserData, EditUserDialog } from './edit-user-dialog';

// Origen: specs/002-modulo-seguridad/spec.md (FR-004, FR-008, FR-013) · tasks.md (T021)

describe('EditUserDialog', () => {
  let fixture: ComponentFixture<EditUserDialog>;
  let store: UsersStore;
  const close = vi.fn();
  const dialogData = {} as EditUserData;
  const el = () => fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(text),
    )!;
  const radios = () => Array.from(el().querySelectorAll<HTMLInputElement>('input[type="radio"]'));
  const jobTitle = () => el().querySelector<HTMLInputElement>('input:not([type="radio"])')!;

  const open = async (username: string, data: Partial<EditUserData> = {}) => {
    const user = store.find(username)!;
    Object.assign(dialogData, { user, profileName: 'Aprobador', blockedReason: null, ...data });
    fixture = TestBed.createComponent(EditUserDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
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
    store = TestBed.inject(UsersStore);
    store.load();
    await vi.waitFor(() => expect(store.loaded()).toBe(true));
  });

  it('muestra usuario, nombre, correo y perfil en solo lectura con «se asigna en Perfiles»', async () => {
    await open('lmora');
    expect(el().textContent).toContain('lmora');
    expect(el().textContent).toContain('Luis Mora');
    expect(el().textContent).toContain('Aprobador');
    expect(el().textContent).toContain('Se asigna en Perfiles');
    expect(jobTitle().value).toBe('Jefe de Riesgo de Crédito');
  });

  it('sin perfil muestra «Sin perfil»; una pre-alta muestra la nota de pendiente', async () => {
    await open('sloor', { profileName: null });
    expect(el().textContent).toContain('Sin perfil');
    expect(el().textContent).toContain('Pendiente hasta su primer ingreso');
  });

  it('sin cambios cierra sin llamar al servicio', async () => {
    const update = vi.spyOn(TestBed.inject(UsersApi), 'update');
    await open('lmora');
    button('Guardar cambios').click();
    expect(update).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledWith();
  });

  it('cambia cargo y estado (inactivar) y cierra con la respuesta', async () => {
    await open('lmora');
    jobTitle().value = '  Gerente  ';
    jobTitle().dispatchEvent(new Event('input'));
    radios()[1].click();
    button('Guardar cambios').click();
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
    expect(close.mock.calls[0][0]).toMatchObject({
      username: 'lmora',
      jobTitle: 'Gerente',
      status: 'inactive',
    });
  });

  it('reactivar a quien nunca ingresó lo deja pendiente (lo decide el servicio)', async () => {
    await open('vparedes');
    expect(radios()[1].checked).toBe(true);
    radios()[0].click();
    button('Guardar cambios').click();
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
    expect(close.mock.calls[0][0]).toMatchObject({ status: 'pending' });
  });

  it('con motivo de bloqueo el estado no se puede cambiar y se explica', async () => {
    await open('mfcevallos', { blockedReason: 'sec.error.BA-SEC-SELF' });
    expect(radios().every((r) => r.disabled)).toBe(true);
    expect(el().textContent).toContain('No puedes aplicarte este cambio a ti mismo.');
  });

  it('error del servicio: se muestra traducido y no cierra', async () => {
    vi.spyOn(TestBed.inject(UsersApi), 'update').mockReturnValueOnce(
      throwError(() => ({ status: 422, code: 'BA-SEC-LAST-ADMIN' })),
    );
    await open('lmora');
    radios()[1].click();
    button('Guardar cambios').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el().querySelector('ui-alert')?.textContent).toContain('sin ningún administrador');
    });
    expect(close).not.toHaveBeenCalled();
  });

  it('conflicto 409: avisa y carga los datos actuales para reintentar', async () => {
    await open('lmora');
    // Otra persona cambió el cargo: el servicio responde 409 y el store recarga los datos actuales.
    const api = TestBed.inject(UsersApi);
    await firstValueFrom(
      api.update('lmora', {
        jobTitle: 'Cambiado por otro',
        rowVersion: store.find('lmora')!.rowVersion,
      }),
    );
    jobTitle().value = 'Mío';
    jobTitle().dispatchEvent(new Event('input'));
    button('Guardar cambios').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el().querySelector('ui-alert')?.textContent).toContain(
        'Otra persona cambió este registro',
      );
      expect(jobTitle().value).toBe('Cambiado por otro');
    });
    expect(close).not.toHaveBeenCalled();
  });

  it('un cargo de más de 120 caracteres no se envía', async () => {
    const update = vi.spyOn(TestBed.inject(UsersApi), 'update');
    await open('lmora');
    (
      fixture.componentInstance as unknown as {
        form: { controls: { jobTitle: { setValue(v: string): void } } };
      }
    ).form.controls.jobTitle.setValue('x'.repeat(121));
    button('Guardar cambios').click();
    expect(update).not.toHaveBeenCalled();
  });
});
