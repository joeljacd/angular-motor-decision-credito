import { Observable } from 'rxjs';
import { User, UserStatus } from '../auth/auth.models';

// Origen: specs/002-modulo-seguridad/spec.md (FR-001, FR-004, FR-013) · tasks.md (T008, T039)

/** Cambios permitidos desde «Usuarios»: cargo y estado. El perfil se asigna en «Perfiles». */
export interface UserChanges {
  status?: UserStatus;
  jobTitle?: string;
  rowVersion: number;
}

/** Contrato del backend (spec 009, `admin.openapi.yaml` 1.5.0; specs/002-modulo-seguridad/contracts/security-api.md). */
export abstract class UsersApi {
  /** GET /security/users */
  abstract list(): Observable<User[]>;
  /** POST /security/users { username, email } — pre-alta sin directorio: queda `pending`, sin perfil ni nombre; 409 `BA-SEC-ALREADY-ENROLLED` si ya tiene alta. */
  abstract create(username: string, email: string): Observable<User>;
  /** PATCH /security/users/{username} — reactivar da `active` o `pending` según haya ingresado; 409 si cambió; 422 por reglas. */
  abstract update(username: string, changes: UserChanges): Observable<User>;
}
