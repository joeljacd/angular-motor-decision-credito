import { inject, Injectable } from '@angular/core';
import { AuthService } from '../../auth/auth.service';
import { NOW } from '../../util/clock';
import { DateFormatService } from '../../config/date-format.service';
import { addDays } from '../../util/date';
import { Observable, of, throwError } from 'rxjs';
import { delay, map } from 'rxjs';
import { MeInfo, Session } from '../../auth/auth.models';
import { buildMeInfo } from '../../auth/me';
import { AuthApi, AuthError } from '../auth.api';
import { CLOCK } from '../../auth/clock';
import { ChangeRequest, ChangeRequestFilter, ChangeRequestsApi, EntityChange, NewChangeRequest } from '../change-requests.api';
import { ACTIONS, actionUsage } from './mock-actions-data';
import { DEMO_USER_IDS } from './mock-data';
import { MOCK_LATENCY_MS } from './mock-latency';
import { MockDb } from './mock-db';

// Origen: specs/004-acciones/spec.md (FR-001, FR-008) · tasks.md (T007)
// Origen: specs/002-modulo-seguridad/spec.md (FR-008, FR-013) · tasks.md (T010)
// Origen: specs/001-login/spec.md (FR-003, FR-005, FR-008, FR-009, FR-012) · tasks.md (T016, T018, T020, T022)
// Origen: specs/003-canales-productos/spec.md (FR-006, FR-010) · tasks.md (T010)
// Origen: specs/003-canales-productos/spec.md (FR-016) · tasks.md (T025)

/** Contraseña que el simulador rechaza como «usuario o contraseña incorrectos» (cualquier otra no vacía entra). */
export const MOCK_WRONG_PASSWORD = 'wrong';

/** Duración del token de acceso simulado (como el real: 15 minutos). */
const MOCK_TOKEN_TTL_MS = 15 * 60 * 1000;

import { MockApiError } from '../api-error';
export { MockApiError };

export abstract class MockBase {
  protected readonly db = inject(MockDb);
  /** Formato de fecha del portal (parámetro de configuración): los simuladores arman sus fechas con él. */
  protected readonly dates = inject(DateFormatService);
  private readonly latency = inject(MOCK_LATENCY_MS);
  protected respond<T>(factory: () => T): Observable<T> {
    return of(null).pipe(
      delay(this.latency),
      map(() => structuredClone(factory())),
    );
  }
}

/**
 * Identidad simulada: cualquier usuario con contraseña no vacía obtiene token (como el AD con su clave), salvo
 * `MOCK_WRONG_PASSWORD`. Quien no está en el simulador recibe «sin pre-alta» en `me`; quien está inactivo, sin perfil o
 * con perfil inactivo, «sin acceso» (FR-003, FR-005).
 */
@Injectable()
export class MockAuthApi extends MockBase implements AuthApi {
  private readonly now = inject(NOW);
  private readonly clock = inject(CLOCK);

  login(username: string, password: string): Observable<Session> {
    if (!password || password === MOCK_WRONG_PASSWORD) {
      return this.respond(() => 0).pipe(
        map(() => {
          throw new AuthError('invalid-credentials', 400);
        }),
      );
    }
    const userId = username.trim().toLowerCase();
    return this.respond(() => {
      const user = this.db.users.find((u) => u.username === userId);
      // Primer ingreso con el directorio activo: la pre-alta pasa de pendiente a activa (spec 002, FR-013).
      if (user?.status === 'pending') {
        user.status = 'active';
        user.rowVersion++;
      }
      if (user?.status === 'active') user.lastAccess = this.dates.dateTime(this.now());
      return this.sessionFor(userId, new Date(this.clock()).toISOString());
    });
  }

  refresh(session: Session): Observable<Session> {
    return this.respond(() => this.sessionFor(session.userId, session.startedAt));
  }

  revoke(): Observable<void> {
    return this.respond(() => undefined);
  }

  me(session: Session): Observable<MeInfo> {
    const user = this.db.users.find((u) => u.username === session.userId);
    if (!user) return throwError(() => new AuthError('not-enrolled', 403));
    const profile = this.db.profiles.find((p) => p.id === user.profile);
    if (user.status !== 'active' || !profile || profile.status !== 'active') {
      return throwError(() => new AuthError('no-access', 403));
    }
    return this.respond(() => buildMeInfo(user, profile));
  }

  demoUsers(): Observable<MeInfo[]> {
    return this.respond(() =>
      DEMO_USER_IDS.map((id) => {
        const u = this.db.users.find((x) => x.username === id)!;
        return buildMeInfo(u, this.db.profiles.find((p) => p.id === u.profile));
      }),
    );
  }

  impersonate(userId: string): Observable<Session> {
    return this.respond(() => this.sessionFor(userId, new Date(this.clock()).toISOString()));
  }

  private sessionFor(userId: string, startedAt: string): Session {
    const stamp = this.clock();
    return {
      accessToken: `mock.${userId}.${stamp}`,
      refreshToken: `mock-refresh.${userId}.${stamp}`,
      expiresAt: new Date(stamp + MOCK_TOKEN_TTL_MS).toISOString(),
      userId,
      startedAt,
    };
  }
}

@Injectable()
export class MockChangeRequestsApi extends MockBase implements ChangeRequestsApi {
  private readonly auth = inject(AuthService);
  private readonly now = inject(NOW);

  list(filter?: ChangeRequestFilter): Observable<ChangeRequest[]> {
    return this.respond(() => (filter?.status ? this.db.requests.filter((r) => r.status === filter.status) : this.db.requests));
  }

  create(request: NewChangeRequest): Observable<ChangeRequest> {
    return this.respond(() => {
      const { entity, ...text } = request;
      // Como el servicio: una sola solicitud pendiente por elemento (409 BA-CRE-3512).
      if (entity && this.db.requests.some((r) => r.status === 'pending' && r.entityType === entity.type && r.entityKey === entity.key)) {
        throw new MockApiError(409, 'Ya hay una solicitud pendiente sobre el elemento', 'BA-CRE-3512');
      }
      if (entity?.type === 'ACTION') this.checkAction(entity);
      const next = Math.max(0, ...this.db.requests.map((r) => Number(r.id.slice(3)))) + 1;
      const created: ChangeRequest = {
        ...text,
        ...(entity ? { entityType: entity.type, entityKey: entity.key, operation: entity.operation } : {}),
        id: `SC-${String(next).padStart(4, '0')}`,
        requester: this.auth.me()?.id ?? '',
        date: this.dates.date(this.now()),
        expiresAt: this.dates.date(addDays(this.now(), 15)),
        status: 'pending',
      };
      this.db.requests.unshift(created);
      return created;
    });
  }

  cancel(id: string): Observable<ChangeRequest> {
    return this.respond(() => this.pending(id, (req) => (req.status = 'cancelled')));
  }

  approve(id: string): Observable<ChangeRequest> {
    return this.respond(() =>
      this.pending(id, (req) => {
        // Control de cuatro ojos: nadie aprueba lo que solicitó.
        if (req.requester === this.auth.me()?.id) throw new MockApiError(403, 'No puedes aprobar tu propia solicitud');
        if (req.stale) throw new MockApiError(409, 'El elemento cambió desde la solicitud');
        req.status = 'approved';
        req.approver = this.auth.me()?.name;
      }),
    );
  }

  reject(id: string, comment: string): Observable<ChangeRequest> {
    return this.respond(() =>
      this.pending(id, (req) => {
        if (req.requester === this.auth.me()?.id) throw new MockApiError(403, 'No puedes rechazar tu propia solicitud');
        req.status = 'rejected';
        req.approver = this.auth.me()?.name;
        req.rejectionReason = comment;
      }),
    );
  }

  /** Reglas del servicio para acciones: código repetido (1211), severidad repetida (1220) y desactivar una acción en uso (4302, con las políticas). */
  private checkAction(entity: EntityChange): void {
    const current = ACTIONS.find((a) => a.code === entity.key);
    if (entity.operation === 'CREATE' && current) {
      throw new MockApiError(400, 'Ya existe un elemento con ese código', 'BA-CRE-1211', [{ field: 'entityKey', code: 'BA-CRE-1211' }]);
    }
    const severity = entity.value?.severity;
    if ((entity.operation === 'CREATE' || entity.operation === 'UPDATE') && ACTIONS.some((a) => a.code !== entity.key && a.severity === severity)) {
      throw new MockApiError(400, 'Ya existe una acción con esa severidad', 'BA-CRE-1220', [{ field: 'severity', code: 'BA-CRE-1220' }]);
    }
    const deactivates = entity.operation === 'DISABLE' || (entity.operation === 'UPDATE' && entity.value?.active === false && current?.active);
    const policies = deactivates ? actionUsage(this.db, entity.key).map((u) => u.policyCode) : [];
    if (policies.length) {
      throw new MockApiError(422, 'El elemento está en uso', 'BA-CRE-4302', [{ field: 'entityKey', code: 'BA-CRE-4302' }, { field: 'policies', code: policies.join(',') }]);
    }
  }

  /** Aplica `mutate` a una solicitud que sigue pendiente; si no, 404/409. */
  private pending(id: string, mutate: (req: ChangeRequest) => void): ChangeRequest {
    const req = this.db.requests.find((r) => r.id === id);
    if (!req) throw new MockApiError(404, 'Solicitud no encontrada');
    if (req.status !== 'pending') throw new MockApiError(409, 'La solicitud ya no está pendiente');
    mutate(req);
    return req;
  }
}
