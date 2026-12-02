import { inject, Provider } from '@angular/core';
import { USER_DISPLAY_NAMES } from '../../state/inbox.service';
import { AuthApi } from '../auth.api';
import { ActionsApi } from '../actions.api';
import { ChangeRequestsApi } from '../change-requests.api';
import { ChannelsProductsApi } from '../channels-products.api';
import { HistoryApi } from '../history.api';
import { IntegrityApi } from '../integrity.api';
import { MastersApi } from '../masters.api';
import { ProfilesApi } from '../profiles.api';
import { SecurityHistoryApi } from '../security-history.api';
import { UsersApi } from '../users.api';
import { WorkflowApi } from '../workflow.api';
import { MockActionsApi } from './mock-actions';
import { MockAuthApi, MockChangeRequestsApi } from './mock-apis';
import { MockChannelsProductsApi } from './mock-channels-products';
import { MockHistoryApi, MockIntegrityApi } from './mock-audit';
import { MockWorkflowApi } from './mock-flows';
import { MockDb } from './mock-db';
import { MockMastersApi } from './mock-masters';
import { MockProfilesApi, MockSecurityHistoryApi, MockUsersApi } from './mock-security';

// Origen: specs/001-login/spec.md (FR-012) · tasks.md (T020)
// Origen: specs/003-canales-productos/spec.md (FR-001) · tasks.md (T010)
// Origen: specs/004-acciones/spec.md (FR-001) · tasks.md (T008)

/**
 * Simuladores de todos los API. La configuración `production` de `angular.json` reemplaza este archivo por
 * `mock.providers.prod.ts` (lista vacía), así ningún simulador ni usuario de ejemplo entra en el paquete de producción.
 */
export function mockApiProviders(): Provider[] {
  return [
    { provide: AuthApi, useClass: MockAuthApi },
    { provide: ChangeRequestsApi, useClass: MockChangeRequestsApi },
    { provide: WorkflowApi, useClass: MockWorkflowApi },
    { provide: IntegrityApi, useClass: MockIntegrityApi },
    { provide: HistoryApi, useClass: MockHistoryApi },
    { provide: UsersApi, useClass: MockUsersApi },
    { provide: MastersApi, useClass: MockMastersApi },
    { provide: ChannelsProductsApi, useClass: MockChannelsProductsApi },
    { provide: ActionsApi, useClass: MockActionsApi },
    { provide: ProfilesApi, useClass: MockProfilesApi },
    { provide: SecurityHistoryApi, useClass: MockSecurityHistoryApi },
    { provide: USER_DISPLAY_NAMES, useFactory: () => Object.fromEntries(inject(MockDb).users.map((u) => [u.username, u.name])) },
  ];
}
