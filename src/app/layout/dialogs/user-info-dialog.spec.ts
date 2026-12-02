import { DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '@core/auth';
import { provideAppConfig } from '@core/config/app-config';
import { DateFormatService } from '@core/config/date-format.service';
import { provideTestApp } from '../../testing';
import { UserInfoDialog } from './user-info-dialog';

// Origen: specs/003-canales-productos/spec.md (FR-014, FR-016) · tasks.md (T023)

describe('UserInfoDialog', () => {
  let fixture: ComponentFixture<UserInfoDialog>;
  const close = vi.fn();
  const el = () => fixture.nativeElement as HTMLElement;
  const cells = () =>
    Object.fromEntries(Array.from(el().querySelectorAll('.cell')).map((c) => [c.querySelector('.k')!.textContent!.trim(), c.querySelector('.v')!.textContent!.trim()]));

  const open = async (config: Partial<typeof environment> = {}) => {
    close.mockReset();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [...provideTestApp(), provideAppConfig({ ...environment, useMocks: true, ...config }), { provide: DialogRef, useValue: { close } }],
    });
    await firstValueFrom(TestBed.inject(AuthService).login('mfcevallos', 'x'));
    fixture = TestBed.createComponent(UserInfoDialog);
    fixture.detectChanges();
  };

  it('muestra quién es la persona y los datos de su sesión', async () => {
    await open();
    expect(el().querySelector('.who-name')!.textContent).toContain('María Fernanda Cevallos');
    const data = cells();
    expect(Object.values(data).length).toBe(7);
    expect(Object.values(data)).toContain(`${environment.adDomain}\\mfcevallos`);
    expect(Object.values(data)).toContain('mfcevallos@bancoamazonas.ec');
    expect(Object.values(data)).toContain(environment.environmentLabel);
  });

  it('el inicio de sesión sale con el formato de fecha del portal (dd/MM/yyyy HH:mm), no con el del navegador', async () => {
    await open();
    const started = TestBed.inject(AuthService).session()!.startedAt;
    const shown = Object.values(cells()).find((v) => /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/.test(v));
    expect(shown).toBe(TestBed.inject(DateFormatService).dateTime(started));
  });

  it('el inicio de sesión sigue el parámetro: con otro formato configurado, cambia', async () => {
    await open({ dateTimeFormat: 'yyyy-MM-dd HH:mm' });
    const shown = Object.values(cells()).find((v) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(v));
    expect(shown).toBe(TestBed.inject(DateFormatService).dateTime(TestBed.inject(AuthService).session()!.startedAt));
  });

  it('«Listo» y la equis cierran el diálogo', async () => {
    await open();
    const buttons = Array.from(el().querySelectorAll<HTMLButtonElement>('button'));
    buttons.find((b) => b.textContent!.includes('Listo'))!.click();
    el().querySelector<HTMLButtonElement>('button.x')!.click();
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('sin sesión no muestra nada', async () => {
    close.mockReset();
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [...provideTestApp(), { provide: DialogRef, useValue: { close } }] });
    fixture = TestBed.createComponent(UserInfoDialog);
    fixture.detectChanges();
    expect(el().querySelector('.hero')).toBeNull();
  });
});
