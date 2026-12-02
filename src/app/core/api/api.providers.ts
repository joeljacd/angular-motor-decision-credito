import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { environment } from '@env/environment';
import { ActionsApi } from './actions.api';
import { AuthApi } from './auth.api';
import { ChangeRequestsApi } from './change-requests.api';
import { ChannelsProductsApi } from './channels-products.api';
import { HistoryApi } from './history.api';
import {
  HttpHistoryApi, HttpIntegrityApi, HttpMastersApi, HttpProfilesApi, HttpSecurityHistoryApi, HttpUsersApi, HttpWorkflowApi,
} from './http/http-audit-security';
import { HttpActionsApi } from './http/http-actions';
import { HttpAuthApi } from './http/http-auth.api';
import { HttpChangeRequestsApi } from './http/http-change-requests';
import { HttpChannelsProductsApi } from './http/http-channels-products';
import { IntegrityApi } from './integrity.api';
import { MastersApi } from './masters.api';
import { mockApiProviders } from './mock/mock.providers';
import { ProfilesApi } from './profiles.api';
import { SecurityHistoryApi } from './security-history.api';
import { UsersApi } from './users.api';
import { WorkflowApi } from './workflow.api';

// Origen: specs/002-modulo-seguridad/spec.md (FR-001, FR-016) · tasks.md (T011)
// Origen: specs/003-canales-productos/spec.md (FR-001, FR-006) · tasks.md (T008, T009)
// Origen: specs/004-acciones/spec.md (FR-001) · tasks.md (T008)
// Origen: specs/001-login/spec.md (FR-012) · tasks.md (T011, T020)

/**
 * Único punto donde se decide Mock vs HTTP (`environment.useMocks`). Los simuladores se registran en
 * `mock/mock.providers.ts`, que la compilación de producción reemplaza por una lista vacía (FR-012).
 *
 * Para agregar un API nuevo: 1) clase abstracta en `core/api/*.api.ts`, 2) mock en `mock/` y en `mock.providers.ts`,
 * 3) http en `http/`, 4) registrarlo aquí.
 */
export function provideApis(): EnvironmentProviders {
  return makeEnvironmentProviders(
    environment.useMocks
      ? mockApiProviders()
      : [
          { provide: AuthApi, useClass: HttpAuthApi },
          { provide: ChangeRequestsApi, useClass: HttpChangeRequestsApi },
          { provide: WorkflowApi, useClass: HttpWorkflowApi },
          { provide: IntegrityApi, useClass: HttpIntegrityApi },
          { provide: HistoryApi, useClass: HttpHistoryApi },
          { provide: UsersApi, useClass: HttpUsersApi },
          { provide: MastersApi, useClass: HttpMastersApi },
          { provide: ChannelsProductsApi, useClass: HttpChannelsProductsApi },
          { provide: ActionsApi, useClass: HttpActionsApi },
          { provide: ProfilesApi, useClass: HttpProfilesApi },
          { provide: SecurityHistoryApi, useClass: HttpSecurityHistoryApi },
        ],
  );
}
