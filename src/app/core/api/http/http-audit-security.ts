import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ActiveState, EngineRole, Profile, User, UserStatus } from '../../auth/auth.models';
import { OptionKey } from '../../auth/permissions';
import { APP_CONFIG } from '../../config/app-config';
import { DateFormatService } from '../../config/date-format.service';
import { FlowDocument, FlowResources } from '../flow.models';
import { HistoryApi, HistoryFilter, HistoryFilterOptions, HistoryPage } from '../history.api';
import { IntegrityApi, IntegrityReport } from '../integrity.api';
import { MastersApi, MastersSnapshot } from '../masters.api';
import { ProfileDraft, ProfilesApi, ProfileSaveResult } from '../profiles.api';
import {
  SecurityChangeType, SecurityEntity, SecurityHistoryApi, SecurityHistoryFilter, SecurityHistoryPage,
} from '../security-history.api';
import { DraftSource, FlowState, FlowVersion, FlowWorkspace, VersionDocument, WorkflowApi } from '../workflow.api';
import { UserChanges, UsersApi } from '../users.api';
import { Envelope, unwrap } from './envelope';

// Origen: specs/002-modulo-seguridad/spec.md (FR-001, FR-002, FR-008, FR-013, FR-016) · tasks.md (T011, T012, T039, T040)
// Origen: specs/001-login/spec.md (FR-015) · tasks.md (T023)
// Origen: specs/003-canales-productos/spec.md (FR-001, FR-016) · tasks.md (T005)

/**
 * Implementaciones HTTP de auditoría (historial, integridad) y seguridad (usuarios, perfiles).
 * ⚠ Rutas y payloads son una PROPUESTA de contrato: confirmar con backend.
 */
abstract class HttpBase {
  protected readonly http = inject(HttpClient);
  protected readonly base = inject(APP_CONFIG).adminApiBaseUrl;
  /** Formato de fecha del portal (parámetro de configuración): las fechas ISO del servicio se convierten a texto aquí. */
  protected readonly dates = inject(DateFormatService);
}

@Injectable()
export class HttpHistoryApi extends HttpBase implements HistoryApi {
  query(filter: HistoryFilter, page: number, size: number): Observable<HistoryPage> {
    let params = new HttpParams().set('page', page).set('size', size);
    for (const [key, value] of Object.entries(filter)) if (value) params = params.set(key, value);
    return this.http.get<HistoryPage>(`${this.base}/history`, { params });
  }
  filterOptions(): Observable<HistoryFilterOptions> {
    return this.http.get<HistoryFilterOptions>(`${this.base}/history/filter-options`);
  }
}

@Injectable()
export class HttpIntegrityApi extends HttpBase implements IntegrityApi {
  alerts(): Observable<string[]> {
    return this.http.get<string[]>(`${this.base}/integrity/alerts`);
  }
  lastReport(): Observable<IntegrityReport> {
    return this.http.get<IntegrityReport>(`${this.base}/integrity/last`);
  }
  verify(): Observable<IntegrityReport> {
    return this.http.post<IntegrityReport>(`${this.base}/integrity/verify`, {});
  }
}

// ── Seguridad (backend spec 009, admin.openapi.yaml 1.5.0: specs/002-modulo-seguridad/contracts/security-api.md) ──
// Respuestas con la envoltura del motor; estados en mayúsculas (el portal los usa en minúsculas); fechas en ISO.

interface UserWire {
  username: string;
  fullName: string | null;
  email: string | null;
  jobTitle: string | null;
  profile: { id: number; code: string; name: string } | null;
  status: string;
  lastAccess: string | null;
  rowVersion: number;
}

interface ProfileWire {
  id: number;
  code: string;
  name: string;
  description?: string | null;
  status: string;
  options: string[];
  roles: string[];
  members: string[];
  updatedAt: string;
  rowVersion: number;
}

interface SaveResultWire {
  profile: ProfileWire;
  moved: { userName: string; fromProfile: { id: number; code: string } | null }[];
  removed: string[];
}

interface HistoryPageWire {
  items: {
    id: string | number;
    at: string;
    by: string;
    entity: SecurityEntity;
    key: string;
    label: string;
    action: string;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
  }[];
  total: number;
}

/** `action` del historial del backend → tipo de cambio del portal. */
const ACTION_TYPE: Record<string, SecurityChangeType> = {
  CREATE: 'created',
  STATUS: 'status',
  ASSIGN_PROFILE: 'members',
  JOB_TITLE: 'data',
  UPDATE: 'data',
  LINK: 'data',
  BASELINE: 'data',
};

/** ISO → fecha con hora en el formato configurado (`dateTimeFormat`); sin fecha → null. */
const dateTimeOrNull = (dates: DateFormatService, iso: string | null): string | null => (iso ? dates.dateTime(iso) : null);

export const fromUserWire = (u: UserWire, dates: DateFormatService): User => ({
  id: u.username,
  username: u.username,
  // El nombre llega con el primer ingreso; mientras tanto se muestra el usuario de red.
  name: u.fullName?.trim() || u.username,
  email: u.email ?? '',
  jobTitle: u.jobTitle ?? '',
  profile: u.profile?.id ?? null,
  status: u.status.toLowerCase() as UserStatus,
  lastAccess: dateTimeOrNull(dates, u.lastAccess),
  rowVersion: u.rowVersion,
});

export const fromProfileWire = (p: ProfileWire, dates: DateFormatService): Profile => ({
  id: p.id,
  code: p.code,
  name: p.name,
  description: p.description ?? '',
  status: p.status.toLowerCase() as ActiveState,
  updatedAt: dates.date(p.updatedAt),
  options: p.options as OptionKey[],
  roles: p.roles as EngineRole[],
  members: p.members,
  rowVersion: p.rowVersion,
});

const fromSaveResultWire = (r: SaveResultWire, dates: DateFormatService): ProfileSaveResult => ({
  profile: fromProfileWire(r.profile, dates),
  moved: r.moved.flatMap((m) => (m.fromProfile ? [{ username: m.userName, fromProfile: m.fromProfile.id }] : [])),
  removed: r.removed,
});

/** Cuerpo de guardar perfil (`SecurityProfileInput`): el backend no guarda la descripción. */
const toProfileInput = ({ code, name, options, roles, members }: ProfileDraft) => ({ code, name, options, roles, members });

@Injectable()
export class HttpUsersApi extends HttpBase implements UsersApi {
  private readonly url = `${this.base}/security/users`;

  list(): Observable<User[]> {
    return this.http.get<Envelope<UserWire[]>>(this.url).pipe(unwrap<UserWire[]>(), map((list) => list.map((u) => fromUserWire(u, this.dates))));
  }
  create(username: string, email: string): Observable<User> {
    return this.http.post<Envelope<UserWire>>(this.url, { username, email }).pipe(unwrap<UserWire>(), map((u) => fromUserWire(u, this.dates)));
  }
  update(username: string, changes: UserChanges): Observable<User> {
    const body = { ...changes, ...(changes.status ? { status: changes.status.toUpperCase() } : {}) };
    return this.http
      .patch<Envelope<UserWire>>(`${this.url}/${encodeURIComponent(username)}`, body)
      .pipe(unwrap<UserWire>(), map((u) => fromUserWire(u, this.dates)));
  }
}

@Injectable()
export class HttpProfilesApi extends HttpBase implements ProfilesApi {
  private readonly url = `${this.base}/security/profiles`;

  list(): Observable<Profile[]> {
    return this.http
      .get<Envelope<ProfileWire[]>>(this.url)
      .pipe(unwrap<ProfileWire[]>(), map((list) => list.map((p) => fromProfileWire(p, this.dates))));
  }
  create(draft: ProfileDraft): Observable<ProfileSaveResult> {
    return this.http
      .post<Envelope<SaveResultWire>>(this.url, toProfileInput(draft))
      .pipe(unwrap<SaveResultWire>(), map((r) => fromSaveResultWire(r, this.dates)));
  }
  update(id: number, draft: ProfileDraft, rowVersion: number): Observable<ProfileSaveResult> {
    return this.http
      .put<Envelope<SaveResultWire>>(`${this.url}/${id}`, { ...toProfileInput(draft), rowVersion })
      .pipe(unwrap<SaveResultWire>(), map((r) => fromSaveResultWire(r, this.dates)));
  }
  setStatus(id: number, status: ActiveState, rowVersion: number): Observable<Profile> {
    return this.http
      .patch<Envelope<ProfileWire>>(`${this.url}/${id}`, { status: status.toUpperCase(), rowVersion })
      .pipe(unwrap<ProfileWire>(), map((p) => fromProfileWire(p, this.dates)));
  }
}

@Injectable()
export class HttpSecurityHistoryApi extends HttpBase implements SecurityHistoryApi {
  history(filter: SecurityHistoryFilter): Observable<SecurityHistoryPage> {
    const { size, ...rest } = filter;
    let params = new HttpParams().set('pageSize', size);
    for (const [key, value] of Object.entries(rest)) if (value !== undefined && value !== '') params = params.set(key, value);
    return this.http.get<Envelope<HistoryPageWire>>(`${this.base}/security/history`, { params }).pipe(
      unwrap<HistoryPageWire>(),
      map((page) => ({
        total: page.total,
        items: page.items.map((c) => ({
          id: c.id,
          at: dateTimeOrNull(this.dates, c.at) ?? '',
          by: c.by,
          entity: c.entity,
          key: c.key,
          label: c.label,
          type: ACTION_TYPE[c.action] ?? 'data',
          before: c.before,
          after: c.after,
        })),
      })),
    );
  }
}

// ── Maestros y flujos ─────────────────────────────────────────────────────

@Injectable()
export class HttpMastersApi extends HttpBase implements MastersApi {
  snapshot(): Observable<MastersSnapshot> {
    return this.http.get<MastersSnapshot>(`${this.base}/masters`);
  }
}

@Injectable()
export class HttpWorkflowApi extends HttpBase implements WorkflowApi {
  currentDraft(): Observable<FlowState> {
    return this.http.get<FlowState>(`${this.base}/flow/draft`);
  }
  workspace(): Observable<FlowWorkspace> {
    return this.http.get<FlowWorkspace>(`${this.base}/flow/workspace`);
  }
  versions(channel: string, product: string): Observable<FlowVersion[]> {
    return this.http.get<FlowVersion[]>(`${this.base}/flows/${encodeURIComponent(channel)}/${encodeURIComponent(product)}/versions`);
  }
  saveDraft(document: FlowDocument, resources: FlowResources): Observable<FlowState> {
    return this.http.put<FlowState>(`${this.base}/flow/draft`, { document, resources });
  }
  versionDocument(channel: string, product: string, version: number): Observable<VersionDocument> {
    return this.http.get<VersionDocument>(`${this.base}/flows/${encodeURIComponent(channel)}/${encodeURIComponent(product)}/versions/${version}`);
  }
  openDraft(source: DraftSource, version?: number, combo?: string): Observable<FlowState> {
    return this.http.post<FlowState>(`${this.base}/flow/draft`, { source, version, combo });
  }
  discardDraft(combo?: string): Observable<FlowState> {
    return this.http.delete<FlowState>(`${this.base}/flow/draft`, { params: combo ? { combo } : {} });
  }
  submit(): Observable<FlowState> {
    return this.http.post<FlowState>(`${this.base}/flow/draft/submit`, {});
  }
  returnDraft(comment: string): Observable<FlowState> {
    return this.http.post<FlowState>(`${this.base}/flow/draft/return`, { comment });
  }
  approveAndPublish(): Observable<FlowState> {
    return this.http.post<FlowState>(`${this.base}/flow/draft/approve`, {});
  }
}
