import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Profile, User } from '@core/auth/auth.models';
import { provideTestApp } from '../../testing';
import { ProfileMembersPicker } from './profile-members-picker';

// Origen: specs/002-modulo-seguridad/spec.md (FR-015, US3-7, US3-8) · tasks.md (T029)

const user = (
  username: string,
  name: string,
  profile: number | null,
  status: User['status'] = 'active',
): User => ({
  id: username,
  username,
  name,
  email: '',
  profile,
  status,
  lastAccess: null,
  jobTitle: '',
  rowVersion: 1,
});
const USERS = [
  user('ana', 'Ana Pérez', 2),
  user('beto', 'Beto Ruiz', 1),
  user('ceci', 'Cecilia Ñúñez', null, 'pending'),
  user('dani', 'Daniel Mora', 3, 'inactive'),
];
const PROFILES = [
  { id: 1, name: 'Este' },
  { id: 2, name: 'Aprobador' },
  { id: 3, name: 'Consulta' },
] as Profile[];

describe('ProfileMembersPicker', () => {
  let fixture: ComponentFixture<ProfileMembersPicker>;
  const el = () => fixture.nativeElement as HTMLElement;
  const item = (username: string) =>
    Array.from(el().querySelectorAll('li')).find((li) =>
      li.textContent?.includes(`(${username})`),
    )!;
  const box = (username: string) => item(username).querySelector('input') as HTMLInputElement;
  const render = async (members: string[], inputs: Record<string, unknown> = {}) => {
    for (const [k, v] of Object.entries({
      value: members,
      users: USERS,
      profiles: PROFILES,
      profileId: 1,
      ...inputs,
    }))
      fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    fixture = TestBed.createComponent(ProfileMembersPicker);
  });

  it('lista a todas las personas por nombre, con estado, perfil actual y contador', async () => {
    await render(['beto'], { me: 'beto' });
    const names = Array.from(el().querySelectorAll('li .who')).map(
      (w) => w.textContent!.trim().split(' (')[0],
    );
    expect(names).toEqual(['Ana Pérez', 'Beto Ruiz', 'Cecilia Ñúñez', 'Daniel Mora']);
    expect(box('beto').checked).toBe(true);
    expect(item('beto').textContent).toContain('Tú');
    expect(item('ana').textContent).toContain('Hoy: Aprobador');
    expect(item('ceci').textContent).toContain('Pendiente');
    expect(item('beto').textContent).not.toContain('Hoy:');
    expect(el().textContent).toContain('1 asignadas');
  });

  it('marcar a quien tiene otro perfil avisa cuál pierde; desmarcar lo quita', async () => {
    await render(['beto']);
    box('ana').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toEqual(['beto', 'ana']);
    expect(item('ana').textContent).toContain('Pierde «Aprobador»');
    box('beto').click();
    expect(fixture.componentInstance.value()).toEqual(['ana']);
  });

  it('busca sin tildes ni mayúsculas; sin coincidencias lo dice', async () => {
    await render([]);
    fixture.componentInstance['search'].set('NUNEZ');
    fixture.detectChanges();
    expect(el().querySelectorAll('li').length).toBe(1);
    expect(el().textContent).toContain('Cecilia');
    fixture.componentInstance['search'].set('zzz');
    fixture.detectChanges();
    expect(el().textContent).toContain('Sin coincidencias');
  });

  it('una persona bloqueada no se puede cambiar y muestra el motivo', async () => {
    await render(['beto'], { locked: new Map([['beto', 'sec.error.BA-SEC-LAST-ADMIN']]) });
    expect(box('beto').disabled).toBe(true);
    expect(item('beto').textContent).toContain('sin ningún administrador');
    (fixture.componentInstance as unknown as { set(u: string, on: boolean): void }).set(
      'beto',
      false,
    );
    expect(fixture.componentInstance.value()).toEqual(['beto']);
  });

  it('deshabilitado bloquea todas las casillas', async () => {
    await render([], { disabled: true });
    expect(
      Array.from(el().querySelectorAll<HTMLInputElement>('li input')).every((b) => b.disabled),
    ).toBe(true);
  });
});
