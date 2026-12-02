import type { Environment } from './environment.model';

// Origen: specs/001-login/spec.md (FR-015, FR-016) · tasks.md (T023)
// Origen: specs/003-canales-productos/spec.md (FR-016) · tasks.md (T002)
// Origen: specs/003-canales-productos/spec.md (FR-007) · tasks.md (T038)

/** Bases relativas: `ng serve` las reenvía al gateway de dev con `proxy.conf.json` (CORS). */

export const environment: Environment = {
  production: false,
  appName: 'Motor de Decisión de Crédito',
  bankName: 'Banco Amazonas',
  environmentLabel: 'Desarrollo',
  authBaseUrl: '/auth',
  adminApiBaseUrl: '/credits/decision-engine-admin/api/v1/admin',
  useMocks: false,
  dateFormat: 'dd/MM/yyyy',
  dateTimeFormat: 'dd/MM/yyyy HH:mm',
  /** Dominio de red mostrado en el login (BAMAZONAS\\usuario). */
  adDomain: 'BAMAZONAS',
  /** Usuarios sugeridos en el login cuando hay mocks. */
  demoUsers: ['mfcevallos', 'lmora', 'aperez', 'cruiz'] as string[],
  demoToday: '2026-11-22',
  features: {
    demoUserSwitcher: true,
    simulateKeyUnavailable: false,
    requestComment: true,
  },
};
