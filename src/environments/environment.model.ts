// Origen: specs/001-login/spec.md (FR-015) · tasks.md (T023)

/** Forma de la configuración por entorno (compartida: environment.ts se reemplaza en el build de desarrollo). */
export interface Environment {
  production: boolean;
  appName: string;
  bankName: string;
  environmentLabel: string;
  /** Servicio de identidad de la plataforma: `{gateway}/auth` (token y revocación). */
  authBaseUrl: string;
  /** Servicio de administración del motor: `{gateway}/credits/decision-engine-admin/api/v1/admin`. */
  adminApiBaseUrl: string;
  useMocks: boolean;
  adDomain: string;
  demoUsers: string[];
  demoToday: string | null;
  features: { demoUserSwitcher: boolean; simulateKeyUnavailable: boolean };
}
