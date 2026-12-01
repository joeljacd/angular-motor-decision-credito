import { Observable } from 'rxjs';
import { ActiveState, EngineRole, Profile } from '../auth/auth.models';
import { OptionKey } from '../auth/permissions';

// Origen: specs/002-modulo-seguridad/spec.md (FR-001, FR-005, FR-012, FR-015) · tasks.md (T008)

/** Lo que se guarda de un perfil en una sola operación (research R-07). */
export interface ProfileDraft {
  code: string;
  name: string;
  description: string;
  options: OptionKey[];
  roles: EngineRole[];
  /** Usuarios de red asignados: quien estaba en otro perfil pasa a este; quien se quita queda sin perfil. */
  members: string[];
}

export interface ProfileSaveResult {
  profile: Profile;
  /** Personas que venían de otro perfil. */
  moved: { username: string; fromProfile: number }[];
  /** Personas que quedaron sin perfil. */
  removed: string[];
}

/** Contrato **propuesto** (specs/002-modulo-seguridad/contracts/security-api.md). */
export abstract class ProfilesApi {
  /** GET /security/profiles */
  abstract list(): Observable<Profile[]>;
  /** POST /security/profiles — 422 `BA-SEC-DUPLICATE` con `details[].field`; 422 por reglas. */
  abstract create(draft: ProfileDraft): Observable<ProfileSaveResult>;
  /** PUT /security/profiles/{id} — una sola operación con miembros; 409 si cambió. */
  abstract update(id: number, draft: ProfileDraft, rowVersion: number): Observable<ProfileSaveResult>;
  /** PATCH /security/profiles/{id} { status, rowVersion } */
  abstract setStatus(id: number, status: ActiveState, rowVersion: number): Observable<Profile>;
}
