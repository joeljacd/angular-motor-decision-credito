import { TestBed } from '@angular/core/testing';
import { provideTestApp } from '../../../testing';
import { BootOverlay } from './boot-overlay';

// Origen: specs/001-login/spec.md (FR-014) · tasks.md (T004)

describe('BootOverlay', () => {
  it('muestra el paso recibido y lo actualiza', async () => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    const fixture = TestBed.createComponent(BootOverlay);
    fixture.componentRef.setInput('step', 'Preparando espacio de trabajo');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.step')?.textContent).toContain('Preparando espacio de trabajo');
    expect(el.querySelector('.step')?.getAttribute('aria-live')).toBe('polite');

    fixture.componentRef.setInput('step', 'Cargando permisos');
    await fixture.whenStable();
    expect(el.querySelector('.step')?.textContent).toContain('Cargando permisos');
  });
});
