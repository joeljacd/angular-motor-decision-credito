import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ActiveState, Profile, User } from '../../auth/auth.models';
import { AuthService } from '../../auth/auth.service';
import { canDeactivateProfile, canDeactivateUser, checkProfileSave, NEW_PROFILE_ID, SecurityRuleCode, SecurityState } from '../../state/security-rules';
import { NOW } from '../../util/clock';
import { ProfileDraft, ProfileSaveResult, ProfilesApi } from '../profiles.api';
import { SecurityChangeType, SecurityEntity, SecurityHistoryApi, SecurityHistoryFilter, SecurityHistoryPage } from '../security-history.api';
import { UserChanges, UsersApi } from '../users.api';
import { MockApiError, MockBase } from './mock-apis';

// Origen: specs/002-modulo-seguridad/spec.md (FR-004, FR-005, FR-007, FR-012, FR-013, FR-015, FR-016) · tasks.md (T010, T011, T039)
// Origen: specs/003-canales-productos/spec.md (FR-016) · tasks.md (T025)

/**
 * Base del simulador de seguridad: se comporta como el servicio propuesto (contracts/security-api.md):
 * aplica las reglas de `security-rules`, controla `rowVersion` y escribe el historial en cada cambio.
 */
abstract class MockSecurityBase extends MockBase {
  private readonly auth = inject(AuthService);
  protected readonly now = inject(NOW);

  protected me(): string | undefined {
    return this.auth.me()?.id;
  }

  protected state(): SecurityState {
    return { users: this.db.users, profiles: this.db.profiles };
  }

  protected reject(code: SecurityRuleCode | 'BA-SEC-DUPLICATE', details?: { field: string }[]): never {
    throw new MockApiError(422, code, code, details);
  }

  protected checkVersion(current: number, sent: number): void {
    if (current !== sent) throw new MockApiError(409, 'El registro cambió desde que se cargó');
  }

  protected record(entity: SecurityEntity, key: string, type: SecurityChangeType, before: Record<string, unknown> | null, after: Record<string, unknown> | null): void {
    const id = Math.max(0, ...this.db.securityHistory.map((c) => Number(c.id))) + 1;
    this.db.securityHistory.push({ id, at: this.dates.dateTime(this.now()), by: this.me() ?? 'system', entity, key, type, before, after });
  }

  /** `members` de cada perfil se deriva de los usuarios (cada persona tiene un solo perfil). */
  protected syncMembers(): void {
    for (const p of this.db.profiles) p.members = this.db.users.filter((u) => u.profile === p.id).map((u) => u.username);
  }
}

@Injectable()
export class MockUsersApi extends MockSecurityBase implements UsersApi {
  list(): Observable<User[]> {
    return this.respond(() => this.db.users);
  }

  /** Pre-alta sin directorio, como el backend: solo valida que el usuario no esté repetido (409 `BA-SEC-ALREADY-ENROLLED`). */
  create(username: string, email: string): Observable<User> {
    return this.respond(() => {
      const key = username.trim().toLowerCase();
      if (this.db.users.some((u) => u.username === key)) {
        throw new MockApiError(409, 'BA-SEC-ALREADY-ENROLLED', 'BA-SEC-ALREADY-ENROLLED');
      }
      const created: User = {
        id: key,
        username: key,
        name: '',
        email: email.trim(),
        profile: null,
        status: 'pending',
        lastAccess: null,
        jobTitle: '',
        rowVersion: 1,
      };
      this.db.users.push(created);
      this.record('user', created.username, 'created', null, { status: 'pending' });
      return created;
    });
  }

  update(username: string, changes: UserChanges): Observable<User> {
    return this.respond(() => {
      const user = this.db.users.find((u) => u.username === username);
      if (!user) throw new MockApiError(404, 'Usuario no encontrado');
      this.checkVersion(user.rowVersion, changes.rowVersion);

      const status = this.nextStatus(user, changes.status);
      if (status === 'inactive' && user.status !== 'inactive') {
        const broken = canDeactivateUser(this.state(), username, this.me());
        if (broken) this.reject(broken);
      }
      const jobTitle = changes.jobTitle?.trim();
      if (jobTitle !== undefined && jobTitle !== user.jobTitle) {
        this.record('user', username, 'data', { jobTitle: user.jobTitle }, { jobTitle });
        user.jobTitle = jobTitle;
      }
      if (status !== user.status) {
        this.record('user', username, 'status', { status: user.status }, { status });
        user.status = status;
      }
      user.rowVersion++;
      return user;
    });
  }

  /** Reactivar vuelve a `active` si ya ingresó alguna vez y a `pending` si nunca ingresó (research R-05). */
  private nextStatus(user: User, requested: User['status'] | undefined): User['status'] {
    if (!requested || requested === user.status) return user.status;
    if (requested === 'inactive') return 'inactive';
    if (user.status === 'inactive') return user.lastAccess ? 'active' : 'pending';
    return user.status; // pendiente ↔ activo solo lo cambia el primer ingreso
  }
}

@Injectable()
export class MockProfilesApi extends MockSecurityBase implements ProfilesApi {
  list(): Observable<Profile[]> {
    return this.respond(() => {
      this.syncMembers();
      return this.db.profiles;
    });
  }

  create(draft: ProfileDraft): Observable<ProfileSaveResult> {
    return this.respond(() => {
      this.checkDuplicates(draft, null);
      const broken = checkProfileSave(this.state(), NEW_PROFILE_ID, draft, this.me());
      if (broken) this.reject(broken);
      const id = Math.max(0, ...this.db.profiles.map((p) => p.id)) + 1;
      const created: Profile = { id, ...this.clean(draft), status: 'active', updatedAt: this.dates.date(this.now()), members: [], rowVersion: 1 };
      this.db.profiles.push(created);
      this.record('profile', String(id), 'created', null, { code: created.code, name: created.name, options: created.options, roles: created.roles });
      return this.applyMembers(created, draft.members);
    });
  }

  update(id: number, draft: ProfileDraft, rowVersion: number): Observable<ProfileSaveResult> {
    return this.respond(() => {
      const profile = this.find(id);
      this.checkVersion(profile.rowVersion, rowVersion);
      this.checkDuplicates(draft, id);
      const broken = checkProfileSave(this.state(), id, draft, this.me());
      if (broken) this.reject(broken);

      const next = this.clean(draft);
      const key = String(id);
      const data = (p: { code: string; name: string; description: string }) => ({ code: p.code, name: p.name, description: p.description });
      if (JSON.stringify(data(profile)) !== JSON.stringify(data(next))) this.record('profile', key, 'data', data(profile), data(next));
      if (!sameSet(profile.options, next.options)) this.record('profile', key, 'options', { options: profile.options }, { options: next.options });
      if (!sameSet(profile.roles, next.roles)) this.record('profile', key, 'roles', { roles: profile.roles }, { roles: next.roles });
      Object.assign(profile, next, { updatedAt: this.dates.date(this.now()) });
      profile.rowVersion++;
      return this.applyMembers(profile, draft.members);
    });
  }

  setStatus(id: number, status: ActiveState, rowVersion: number): Observable<Profile> {
    return this.respond(() => {
      const profile = this.find(id);
      this.checkVersion(profile.rowVersion, rowVersion);
      if (status === 'inactive' && profile.status === 'active') {
        const broken = canDeactivateProfile(this.state(), id);
        if (broken) this.reject(broken);
      }
      if (status !== profile.status) this.record('profile', String(id), 'status', { status: profile.status }, { status });
      profile.status = status;
      profile.updatedAt = this.dates.date(this.now());
      profile.rowVersion++;
      return profile;
    });
  }

  /** Asigna `members` a este perfil: quien venía de otro se mueve; quien se quita queda sin perfil. */
  private applyMembers(profile: Profile, members: string[]): ProfileSaveResult {
    const moved: ProfileSaveResult['moved'] = [];
    const removed: string[] = [];
    for (const user of this.db.users) {
      const marked = members.includes(user.username);
      if (marked && user.profile !== profile.id) {
        if (user.profile !== null) moved.push({ username: user.username, fromProfile: user.profile });
        user.profile = profile.id;
        user.rowVersion++;
      } else if (!marked && user.profile === profile.id) {
        removed.push(user.username);
        user.profile = null;
        user.rowVersion++;
      }
    }
    const before = profile.members;
    this.syncMembers();
    if (!sameSet(before, profile.members)) this.record('profile', String(profile.id), 'members', { members: before }, { members: profile.members });
    return { profile, moved, removed };
  }

  private checkDuplicates(draft: ProfileDraft, selfId: number | null): void {
    const norm = (s: string) => s.trim().toLowerCase();
    const others = this.db.profiles.filter((p) => p.id !== selfId);
    const fields = (['code', 'name'] as const).filter((f) => others.some((p) => norm(p[f]) === norm(draft[f])));
    if (fields.length) this.reject('BA-SEC-DUPLICATE', fields.map((field) => ({ field })));
  }

  private clean(draft: ProfileDraft): Pick<Profile, 'code' | 'name' | 'description' | 'options' | 'roles'> {
    return { code: draft.code.trim().toUpperCase(), name: draft.name.trim(), description: draft.description.trim(), options: [...draft.options], roles: [...draft.roles] };
  }

  private find(id: number): Profile {
    const profile = this.db.profiles.find((p) => p.id === id);
    if (!profile) throw new MockApiError(404, 'Perfil no encontrado');
    return profile;
  }
}

@Injectable()
export class MockSecurityHistoryApi extends MockSecurityBase implements SecurityHistoryApi {
  history(filter: SecurityHistoryFilter): Observable<SecurityHistoryPage> {
    return this.respond(() => {
      const rows = this.db.securityHistory
        .filter(
          (c) =>
            c.entity === filter.entity &&
            (!filter.key || c.key === filter.key) &&
            (!filter.from || this.dates.toIsoDay(c.at) >= filter.from) &&
            (!filter.to || this.dates.toIsoDay(c.at) <= filter.to),
        )
        .sort((a, b) => Number(b.id) - Number(a.id));
      return { items: rows.slice((filter.page - 1) * filter.size, filter.page * filter.size), total: rows.length };
    });
  }
}

function sameSet<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}
