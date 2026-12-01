import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EngineRole } from '@core/auth/auth.models';
import { provideTestApp } from '../../testing';
import { ProfileRolesPicker } from './profile-roles-picker';

// Origen: specs/002-modulo-seguridad/spec.md (FR-012, US3-6) · tasks.md (T028)

describe('ProfileRolesPicker', () => {
  let fixture: ComponentFixture<ProfileRolesPicker>;
  const el = () => fixture.nativeElement as HTMLElement;
  const boxes = () => Array.from(el().querySelectorAll<HTMLInputElement>('ui-checkbox input'));
  const render = async (roles: EngineRole[], inputs: Record<string, unknown> = {}) => {
    fixture.componentRef.setInput('value', roles);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    fixture = TestBed.createComponent(ProfileRolesPicker);
  });

  it('muestra solicitar, aprobar y auditar con su ayuda', async () => {
    await render(['approve']);
    expect(boxes().map((b) => b.checked)).toEqual([false, true, false]);
    expect(el().textContent).toContain('Solicitar');
    expect(el().textContent).toContain('Aprobar y publicar; nunca sobre lo propio');
    expect(el().textContent).toContain('Consultar historial e integridad del motor');
  });

  it('marcar mantiene el orden de los roles y desmarcar los quita', async () => {
    await render(['audit']);
    boxes()[0].click();
    expect(fixture.componentInstance.value()).toEqual(['request', 'audit']);
    boxes()[2].click();
    expect(fixture.componentInstance.value()).toEqual(['request']);
  });

  it('con lockApprove no deja quitar «Aprobar» y explica por qué', async () => {
    await render(['approve'], { lockApprove: true });
    expect(boxes()[1].disabled).toBe(true);
    expect(el().querySelector('.reason')?.textContent).toContain(
      'sin ningún perfil activo con el rol «Aprobar»',
    );
    (fixture.componentInstance as unknown as { set(r: EngineRole, on: boolean): void }).set(
      'approve',
      false,
    );
    expect(fixture.componentInstance.value()).toEqual(['approve']);
  });

  it('lockApprove sin «Aprobar» marcado no bloquea nada; deshabilitado bloquea todo', async () => {
    await render([], { lockApprove: true });
    expect(boxes().some((b) => b.disabled)).toBe(false);
    expect(el().querySelector('.reason')).toBeNull();
    await render([], { disabled: true });
    expect(boxes().every((b) => b.disabled)).toBe(true);
  });
});
