import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Profile, User } from '@core/auth/auth.models';
import { provideTestApp } from '../../testing';
import { UsersTable } from './users-table';

// Origen: specs/002-modulo-seguridad/spec.md (FR-002, FR-004, FR-006) · tasks.md (T017)

const user = (username: string, patch: Partial<User> = {}): User => ({
  id: username,
  username,
  name: `Nombre ${username}`,
  email: `${username}@x`,
  profile: 1,
  status: 'active',
  lastAccess: '22/11/2026 09:00',
  jobTitle: '',
  rowVersion: 1,
  ...patch,
});
const PROFILES = [
  { id: 1, name: 'Administrador', status: 'active' },
  { id: 2, name: 'Viejo', status: 'inactive' },
] as Profile[];

describe('UsersTable', () => {
  let fixture: ComponentFixture<UsersTable>;
  const el = () => fixture.nativeElement as HTMLElement;
  const rows = () => Array.from(el().querySelectorAll('tbody tr'));
  const render = (inputs: Record<string, unknown>) => {
    for (const [k, v] of Object.entries({ profiles: PROFILES, ...inputs }))
      fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    fixture = TestBed.createComponent(UsersTable);
  });

  it('muestra usuario, nombre, perfil (o «Sin perfil»), estado traducido y último acceso (o «—»)', () => {
    render({
      users: [
        user('ana'),
        user('beto', { profile: null, status: 'pending', lastAccess: null }),
        user('caro', { profile: 2, status: 'inactive' }),
      ],
      me: 'ana',
    });
    const [ana, beto, caro] = rows();
    expect(ana.textContent).toContain('ana');
    expect(ana.textContent).toContain('Administrador');
    expect(ana.textContent).toContain('Activo');
    expect(ana.textContent).toContain('Tú');
    expect(beto.textContent).toContain('Sin perfil');
    expect(beto.textContent).toContain('Pendiente');
    expect(beto.textContent).toContain('—');
    expect(caro.textContent).toContain('Inactivo');
    expect(caro.className).toContain('inactive');
  });

  it('sin permiso de administrar no hay columna ni botones de acción', () => {
    render({ users: [user('ana')], canAdmin: false });
    expect(el().querySelectorAll('th').length).toBe(5);
    expect(el().querySelector('tbody button')).toBeNull();
  });

  it('con permiso: editar e inactivar emiten la fila; reactivar para inactivos', () => {
    const edits: User[] = [];
    const toggles: User[] = [];
    fixture.componentInstance.edit.subscribe((u) => edits.push(u));
    fixture.componentInstance.toggleStatus.subscribe((u) => toggles.push(u));
    render({ users: [user('ana'), user('caro', { status: 'inactive' })], canAdmin: true });
    const [anaRow, caroRow] = rows();
    const [edit, deactivate] = Array.from(anaRow.querySelectorAll('button'));
    expect(deactivate.textContent).toContain('Inactivar');
    edit.click();
    deactivate.click();
    const reactivate = caroRow.querySelectorAll('button')[1];
    expect(reactivate.textContent).toContain('Reactivar');
    reactivate.click();
    expect(edits.map((u) => u.username)).toEqual(['ana']);
    expect(toggles.map((u) => u.username)).toEqual(['ana', 'caro']);
  });

  it('inactivar queda deshabilitado con su motivo; todo queda deshabilitado si la edición está bloqueada', () => {
    render({
      users: [user('ana'), user('beto')],
      canAdmin: true,
      blocked: new Map([['ana', 'sec.error.BA-SEC-SELF']]),
    });
    const anaDeactivate = rows()[0].querySelectorAll('button')[1] as HTMLButtonElement;
    expect(anaDeactivate.disabled).toBe(true);
    expect(anaDeactivate.title).toBe('No puedes aplicarte este cambio a ti mismo.');
    expect(rows()[0].querySelector('#why-ana')?.textContent).toContain('ti mismo');
    expect((rows()[1].querySelectorAll('button')[1] as HTMLButtonElement).disabled).toBe(false);

    render({ locked: true });
    expect(
      Array.from(el().querySelectorAll<HTMLButtonElement>('tbody button')).every((b) => b.disabled),
    ).toBe(true);
  });
});
