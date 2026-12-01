import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CATALOG_KEYS } from '@core/auth/permission-catalog';
import { OptionKey } from '@core/auth/permissions';
import { provideTestApp } from '../../testing';
import { ProfileModulesPicker } from './profile-modules-picker';

// Origen: specs/002-modulo-seguridad/spec.md (FR-015, Edge Cases) · tasks.md (T027)

describe('ProfileModulesPicker', () => {
  let fixture: ComponentFixture<ProfileModulesPicker>;
  const el = () => fixture.nativeElement as HTMLElement;
  const value = () => fixture.componentInstance.value();
  const box = (label: string) =>
    Array.from(el().querySelectorAll('ui-checkbox'))
      .find((c) => c.textContent?.trim().startsWith(label))!
      .querySelector('input') as HTMLInputElement;
  const render = async (options: OptionKey[], disabled = false) => {
    fixture.componentRef.setInput('value', options);
    fixture.componentRef.setInput('disabled', disabled);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    fixture = TestBed.createComponent(ProfileModulesPicker);
  });

  it('muestra todos los módulos con sus opciones y acciones, y el contador', async () => {
    await render(['home', 'users']);
    expect(el().querySelectorAll('fieldset').length).toBe(5);
    expect(el().textContent).toContain('Seguridad');
    expect(el().textContent).toContain('Administrar seguridad');
    expect(el().textContent).toContain('Crear y editar usuarios y perfiles');
    expect(el().textContent).toContain(`2/${CATALOG_KEYS.length} marcadas`);
    expect(box('Usuarios').checked).toBe(true);
    expect(box('Perfiles').checked).toBe(false);
  });

  it('marcar y desmarcar una opción o una acción', async () => {
    await render(['home']);
    box('Perfiles').click();
    box('Administrar seguridad').click();
    expect(value()).toEqual(['home', 'profiles', 'cap.security.admin']);
    box('Perfiles').click();
    expect(value()).toEqual(['home', 'cap.security.admin']);
  });

  it('la casilla del módulo marca o quita todas sus opciones y acciones', async () => {
    await render([]);
    const security = el()
      .querySelectorAll('fieldset')[4]
      .querySelector('legend input') as HTMLInputElement;
    security.click();
    expect(value()).toEqual(['users', 'profiles', 'cap.security.admin']);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(security.checked).toBe(true);
    security.click();
    expect(value()).toEqual([]);
  });

  it('«Marcar todo» y «Quitar todo»; sin opciones avisa que el perfil no da acceso', async () => {
    await render(['home']);
    expect(el().querySelector('ui-alert')).toBeNull();
    Array.from(el().querySelectorAll<HTMLButtonElement>('.link'))
      .find((b) => b.textContent?.includes('Marcar todo'))!
      .click();
    expect(value()).toEqual([...CATALOG_KEYS]);
    Array.from(el().querySelectorAll<HTMLButtonElement>('.link'))
      .find((b) => b.textContent?.includes('Quitar todo'))!
      .click();
    fixture.detectChanges();
    expect(value()).toEqual([]);
    expect(el().querySelector('ui-alert')?.textContent).toContain('no da acceso');
  });

  it('deshabilitado: casillas y enlaces no se pueden usar', async () => {
    await render(['home'], true);
    expect(box('Inicio').disabled).toBe(true);
    expect(
      Array.from(el().querySelectorAll<HTMLButtonElement>('.link')).every((b) => b.disabled),
    ).toBe(true);
  });
});
