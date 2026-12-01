/**
 * Entorno base (build de producción). Sin simuladores ni usuarios de demostración (FR-012): la configuración `production`
 * de `angular.json` además reemplaza `core/api/mock/mock.providers.ts` por su versión vacía.
 * Bases relativas: en los ambientes publicados el portal se sirve detrás del gateway. Si un ambiente necesita otra base,
 * se cambia solo este archivo.
 */
import type { Environment } from './environment.model';

// Origen: specs/001-login/spec.md (FR-012, FR-015) · tasks.md (T020, T023)

export const environment: Environment = {
  production: true,
  appName: 'Motor de Decisión de Crédito',
  bankName: 'Banco Amazonas',
  environmentLabel: 'Producción',
  authBaseUrl: '/auth',
  adminApiBaseUrl: '/credits/decision-engine-admin/api/v1/admin',
  useMocks: false,
  /** Dominio de red mostrado en el login (BAMAZONAS\usuario). */
  adDomain: 'BAMAZONAS',
  /** Usuarios sugeridos en el login: solo existen con mocks. */
  demoUsers: [] as string[],
  /** Fecha "hoy" fija solo para los datos de demostración (ISO). null = fecha real. */
  demoToday: null as string | null,
  features: {
    /** Selector "Ver el portal como…" (solo tiene sentido con mocks). */
    demoUserSwitcher: false,
    /** Simula el 503 "Llave no disponible" (edición deshabilitada). */
    simulateKeyUnavailable: false,
  },
};
