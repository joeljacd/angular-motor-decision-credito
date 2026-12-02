import { DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ThemeService } from '@core/theme';
import { provideTestApp } from '../../testing';
import { ThemeDialog } from './theme-dialog';

// Origen: specs/003-canales-productos/spec.md (FR-014) · tasks.md (T024)

describe('ThemeDialog', () => {
  let fixture: ComponentFixture<ThemeDialog>;
  let theme: ThemeService;
  const close = vi.fn();
  const el = () => fixture.nativeElement as HTMLElement;
  const presets = () => Array.from(el().querySelectorAll<HTMLButtonElement>('button.preset'));
  const button = (text: string) => Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.includes(text));

  beforeEach(() => {
    close.mockReset();
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [...provideTestApp(), { provide: DialogRef, useValue: { close } }] });
    theme = TestBed.inject(ThemeService);
    fixture = TestBed.createComponent(ThemeDialog);
    fixture.detectChanges();
  });

  it('muestra un botón por cada tema (preset), con el activo marcado', () => {
    expect(presets().length).toBe(theme.presets.length);
    const active = presets().filter((p) => p.getAttribute('aria-checked') === 'true');
    expect(active.length).toBe(1);
    expect(active[0].textContent).toContain(theme.preset().label);
    expect(el().querySelector('[role="radiogroup"]')).not.toBeNull();
  });

  it('elegir un tema lo aplica y pasa a ser el activo', () => {
    const other = theme.presets.find((p) => p.id !== theme.presetId())!;
    presets()
      .find((b) => b.textContent!.includes(other.label))!
      .click();
    fixture.detectChanges();
    expect(theme.presetId()).toBe(other.id);
    expect(presets().find((b) => b.getAttribute('aria-checked') === 'true')!.textContent).toContain(other.label);
  });

  it('el color de acento: sin personalizar muestra el del tema y no ofrece «restablecer»; al elegir uno, lo aplica y aparece «restablecer»', () => {
    expect(theme.accent()).toBeNull();
    expect(el().querySelector('.accent code')!.textContent!.trim().toLowerCase()).toBe(String(theme.preset()[theme.resolvedMode()]['--color-accent']).toLowerCase());
    expect(el().querySelector('.accent button')).toBeNull();

    const input = el().querySelector<HTMLInputElement>('input[type="color"]')!;
    input.value = '#1a8f3c';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(theme.accent()).toBe('#1a8f3c');
    expect(el().querySelector('.accent code')!.textContent!.trim()).toBe('#1a8f3c');

    el().querySelector<HTMLButtonElement>('.accent button')!.click();
    fixture.detectChanges();
    expect(theme.accent()).toBeNull();
    expect(el().querySelector('.accent button')).toBeNull();
  });

  it('el modo claro/oscuro/sistema se cambia desde el selector', () => {
    const options = Array.from(el().querySelectorAll<HTMLLabelElement>('ui-segmented label.opt'));
    expect(options.map((o) => o.textContent!.trim())).toEqual(['Claro', 'Oscuro', 'Sistema']);
    const dark = options.find((o) => o.textContent!.includes('Oscuro'))!.querySelector<HTMLInputElement>('input')!;
    dark.checked = true;
    dark.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(theme.mode()).toBe('dark');
  });

  it('«Restablecer» vuelve al tema por defecto y quita el acento; «Listo» cierra', () => {
    theme.setPreset(theme.presets.find((p) => p.id !== theme.presetId())!.id);
    theme.setAccent('#1a8f3c');
    fixture.detectChanges();
    button('Restablecer')!.click();
    fixture.detectChanges();
    expect(theme.accent()).toBeNull();
    button('Listo')!.click();
    expect(close).toHaveBeenCalledTimes(1);
  });
});
