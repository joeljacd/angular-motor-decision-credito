import { Profile, User } from '../../auth/auth.models';
import { ASSIGNABLE_MASTER_KEYS, CATALOG_KEYS } from '../../auth/permission-catalog';
import { ChangeRequest } from '../change-requests.api';
import { SecurityChange } from '../security-history.api';
import { FlowState } from '../workflow.api';

// Origen: specs/002-modulo-seguridad/spec.md (FR-005, FR-012, FR-013, FR-015) · tasks.md (T007, T042)

// Datos de demostración portados del prototipo. Reemplazables por el backend (ver api.providers.ts).
// Los perfiles separan opciones del portal (`options`) y roles del motor (`roles`); `members` se calcula de los usuarios.

const profile = (id: number, name: string, description: string, status: Profile['status'], updatedAt: string, options: Profile['options'], roles: Profile['roles']): Profile => ({
  id,
  code: `PRF-${String(id).padStart(3, '0')}`,
  name,
  description,
  status,
  updatedAt,
  options,
  roles,
  members: [],
  rowVersion: 1,
});

const PROFILES: Profile[] = [
  profile(1, 'Administrador', 'Acceso total, incluida la seguridad del portal.', 'active', '03/11/2026', [...CATALOG_KEYS], ['request', 'approve', 'audit']),
  profile(2, 'Aprobador', 'Aprueba borradores y solicitudes; también solicita y edita.', 'active', '14/11/2026',
    ['home', 'flows', 'requests', ...ASSIGNABLE_MASTER_KEYS, 'history', 'integrity'], ['request', 'approve', 'audit']),
  profile(3, 'Solicitador', 'Edita borradores y crea solicitudes de cambio.', 'active', '14/11/2026',
    ['home', 'flows', 'requests', ...ASSIGNABLE_MASTER_KEYS, 'history'], ['request', 'audit']),
  profile(4, 'Solo consulta', 'Lectura de inicio, flujos y maestros.', 'active', '02/10/2026', ['home', 'flows', ...ASSIGNABLE_MASTER_KEYS], []),
  profile(5, 'Auditor (heredado)', 'Lectura de historial e integridad.', 'inactive', '11/05/2026', ['history', 'integrity'], ['audit']),
];

/** Usuarios que se ofrecen en el login y en "Ver el portal como…". */
export const DEMO_USER_IDS = ['mfcevallos', 'lmora', 'aperez', 'cruiz'] as const;

const user = (username: string, name: string, profile: number | null, status: User['status'], lastAccess: string | null, jobTitle = ''): User => ({
  id: username,
  username,
  name,
  email: `${username}@bancoamazonas.ec`,
  profile,
  status,
  lastAccess,
  jobTitle,
  rowVersion: 1,
});

const norm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const EXTRA_NAMES = [
  'Juan Carlos Pérez', 'Andrea Salazar', 'Luis Miguel Torres', 'Gabriela Mora', 'Diego Andrade', 'Paola Villacís',
  'Fernando Ruiz', 'Daniela Herrera', 'Santiago Ortiz', 'Valeria Paredes', 'Christian Vega', 'Carolina Benítez',
  'Marco Jaramillo', 'Lucía Espinoza', 'Esteban Cárdenas', 'Natalia Guerrero', 'Ricardo Zambrano', 'Karla Montalvo',
];
const EXTRA_PROFILES = [3, 3, 4, 2, 3, 4, 3, 2, 4, 3, 3, 4, 2, 3, 4, 3, 5, 3];
const INACTIVE_IDX = [4, 9, 15];
/** Inactivos que ya ingresaron alguna vez (al reactivarlos vuelven a activo; los demás, a pendiente). */
const INACTIVE_WITH_ACCESS_IDX = [4];

export const MOCK_USERS: User[] = [
  user('mfcevallos', 'María Fernanda Cevallos', 1, 'active', '22/11/2026 09:14', 'Jefe de Seguridad de la Información'),
  user('lmora', 'Luis Mora', 2, 'active', '22/11/2026 08:51', 'Jefe de Riesgo de Crédito'),
  user('aperez', 'Ana Pérez', 3, 'active', '22/11/2026 10:42', 'Analista de Políticas de Crédito'),
  user('cruiz', 'Carla Ruiz', 4, 'active', '21/11/2026 16:20', 'Analista de Cumplimiento'),
  ...EXTRA_NAMES.map((n, i) => {
    const p = n.split(' ');
    const inactive = INACTIVE_IDX.includes(i);
    const lastAccess =
      inactive && !INACTIVE_WITH_ACCESS_IDX.includes(i)
        ? null
        : `${String(21 - (i % 18)).padStart(2, '0')}/11/2026 ${String(8 + (i % 9)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}`;
    return user(norm(p[0][0] + p[p.length - 1]), n, EXTRA_PROFILES[i], inactive ? 'inactive' : 'active', lastAccess);
  }),
  // Pre-alta que aún no ingresa: pendiente y sin perfil.
  user('sloor', 'Sebastián Loor', null, 'pending', null),
];

export const MOCK_PROFILES: Profile[] = PROFILES.map((p) => ({ ...p, members: MOCK_USERS.filter((u) => u.profile === p.id).map((u) => u.username) }));

/** Historial de seguridad de ejemplo (lo escribe el servicio; aquí, el simulador en cada cambio). */
export const MOCK_SECURITY_HISTORY: SecurityChange[] = [
  { id: 1, at: '03/11/2026 09:02', by: 'mfcevallos', entity: 'profile', key: '1', type: 'options', before: { options: ['users'] }, after: { options: ['users', 'profiles', 'cap.security.admin'] } },
  { id: 2, at: '14/11/2026 11:20', by: 'mfcevallos', entity: 'profile', key: '2', type: 'roles', before: { roles: ['request'] }, after: { roles: ['request', 'approve', 'audit'] } },
  { id: 3, at: '18/11/2026 15:45', by: 'mfcevallos', entity: 'user', key: 'dandrade', type: 'status', before: { status: 'active' }, after: { status: 'inactive' } },
  { id: 4, at: '20/11/2026 10:10', by: 'mfcevallos', entity: 'user', key: 'sloor', type: 'created', before: null, after: { status: 'pending' } },
];

export const MOCK_REQUESTS: ChangeRequest[] = [
  { id: 'SC-0143', type: 'Sellado', element: 'Versión 1 · 2 Agencias / 1 Auto Plan', action: 'Sellar', requester: 'lmora', date: '21/11/2026', expiresAt: '06/12/2026', status: 'pending',
    current: { Sello: 'Sin sellar' }, proposed: { Sello: 'Sellada' }, comment: 'Versión publicada sin sello tras la migración del 18/11.' },
  { id: 'SC-0141', type: 'Parámetro', element: 'DIAS_VENCIMIENTO', action: 'Cambio', requester: 'lmora', date: '21/11/2026', expiresAt: '06/12/2026', status: 'pending',
    current: { Código: 'DIAS_VENCIMIENTO', Ámbito: 'Global', Valor: '15' }, proposed: { Código: 'DIAS_VENCIMIENTO', Ámbito: 'Global', Valor: '20' }, comment: 'Alinear con el calendario del comité de crédito 2027.' },
  { id: 'SC-0140', type: 'Canal', element: '1 Solicitudes Web', action: 'Cambio', requester: 'lmora', date: '12/11/2026', expiresAt: '27/11/2026', status: 'pending',
    current: { Código: '1', Nombre: 'Solicitudes Web', Habilitado: 'Sí' }, proposed: { Código: '1', Nombre: 'Solicitudes Web y App', Habilitado: 'Sí' }, comment: 'Unificar canal web y app móvil.' },
  { id: 'SC-0139', type: 'Acción', element: 'E · ECA', action: 'Cambio', requester: 'lmora', date: '09/11/2026', expiresAt: '24/11/2026', status: 'pending',
    current: { Código: 'E', Nombre: 'ECA', Severidad: '20', Color: 'AMARILLO', Detiene: 'No' }, proposed: { Código: 'E', Nombre: 'EVALUACIÓN COMITÉ', Severidad: '20', Color: 'AMARILLO', Detiene: 'No' }, comment: 'Nombre más claro para el área comercial.' },
  { id: 'SC-0137', type: 'Canal–producto', element: '2 Agencias / 3 Microcrédito', action: 'Habilitar', requester: 'lmora', date: '08/11/2026', expiresAt: '23/11/2026', status: 'pending', stale: true,
    current: { Canal: '2 Agencias', Producto: '3 Microcrédito', Habilitado: 'No' }, proposed: { Canal: '2 Agencias', Producto: '3 Microcrédito', Habilitado: 'Sí' }, comment: 'Piloto de microcrédito en agencias.' },
  { id: 'SC-0136', type: 'Rol', element: 'GG-CRED-CONSULTA', action: 'Alta', requester: 'aperez', date: '16/11/2026', expiresAt: '01/12/2026', status: 'pending',
    current: {}, proposed: { 'Id de rol': 'GG-CRED-CONSULTA', Nombre: 'Consulta de crédito', Solicitar: 'No', Aprobar: 'No', Auditar: 'Sí', Activo: 'Sí' }, comment: 'Acceso de lectura para el área de cumplimiento.' },
  { id: 'SC-0133', type: 'Producto', element: '4 Tarjeta Joven', action: 'Alta', requester: 'aperez', date: '02/11/2026', expiresAt: '17/11/2026', status: 'approved', approver: 'Luis Mora',
    current: {}, proposed: { Código: '4', Nombre: 'Tarjeta Joven', Habilitado: 'Sí' }, comment: '' },
  { id: 'SC-0130', type: 'Catálogo', element: 'CANTONES_ACEPTADOS', action: 'Cambio', requester: 'aperez', date: '28/10/2026', expiresAt: '12/11/2026', status: 'rejected', approver: 'Luis Mora',
    rejectionReason: 'Falta sustento del área comercial para incluir Galápagos.', current: { Fuente: 'Manual' }, proposed: { Fuente: 'Servicio' }, comment: '' },
  { id: 'SC-0128', type: 'Canal', element: '3 Banca Móvil', action: 'Deshabilitar', requester: 'aperez', date: '20/10/2026', expiresAt: '04/11/2026', status: 'cancelled',
    current: { Habilitado: 'Sí' }, proposed: { Habilitado: 'No' }, comment: '' },
  { id: 'SC-0121', type: 'Parámetro', element: 'FORMATO_FECHA', action: 'Cambio', requester: 'aperez', date: '01/10/2026', expiresAt: '16/10/2026', status: 'expired',
    current: { Valor: 'MM/dd/yyyy' }, proposed: { Valor: 'dd/MM/yyyy' }, comment: '' },
];

export const MOCK_FLOW: FlowState = {
  status: 'editing',
  returnComment: 'Revisar el umbral de ingreso de PA-006: el comité aprobó 850.00 solo para dependientes. — María Fernanda Cevallos, 21/11/2026',
  openedBy: 'Ana Pérez',
  openedId: 'aperez',
  openedAt: '20/11/2026',
  editors: ['aperez', 'lmora'],
  editorNames: 'Ana Pérez, Luis Mora',
  last: '22/11/2026 10:42',
  expiresAt: '05/12/2026',
  sentAt: '',
};

export const MOCK_INTEGRITY_ALERTS: string[] = [
  'La versión 3 de Agencias / Consumo tiene firma inválida: el motor no evalúa este canal + producto.',
  'Sello global inválido: el motor no evalúa ningún canal.',
];
