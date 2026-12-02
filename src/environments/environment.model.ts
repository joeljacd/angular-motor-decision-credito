// Origen: specs/001-login/spec.md (FR-015) · tasks.md (T023)
// Origen: specs/003-canales-productos/spec.md (FR-016) · tasks.md (T002)
// Origen: specs/003-canales-productos/spec.md (FR-007) · tasks.md (T038)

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
  /** Formato de las fechas que muestra el portal (patrón de `formatDate`): una sola fuente, no se escribe a mano en cada pantalla. */
  dateFormat: string;
  /** Formato de las fechas con hora. */
  dateTimeFormat: string;
  adDomain: string;
  demoUsers: string[];
  demoToday: string | null;
  features: {
    demoUserSwitcher: boolean;
    simulateKeyUnavailable: boolean;
    /** El servicio ya guarda el «Comentario para el aprobador» al crear una solicitud (spec 012 del backend). Con `false` el portal lo pide pero no lo envía. */
    requestComment: boolean;
  };
}
