import { I18nKey } from '../i18n/es';
import { CapabilityKey, isScreenKey, MASTER_KEYS, OptionKey, ScreenKey } from './permissions';

// Origen: specs/002-modulo-seguridad/spec.md (FR-005, FR-015) · tasks.md (T005, T042)

/**
 * Pantallas que el backend retiró de su catálogo (`GET /security/catalog`, 12 claves): ningún perfil puede asignarlas.
 * `m-roles` sigue en el menú y en las rutas, pero sin perfil que la dé nadie la ve (su retiro queda fuera de esta spec).
 */
export const RETIRED_KEYS: readonly ScreenKey[] = ['m-roles'];

/** Maestros que se asignan a un perfil (sin los retirados). */
export const ASSIGNABLE_MASTER_KEYS: readonly ScreenKey[] = MASTER_KEYS.filter((k) => !RETIRED_KEYS.includes(k));

/** Módulos del catálogo; coinciden con los grupos del menú (`NavGroupId`) más el inicio. */
export type PermissionModuleId = 'home' | 'engine' | 'masters' | 'audit' | 'security';

/** Módulo asignable a un perfil: sus pantallas (opciones) y sus acciones. */
export interface PermissionModule {
  id: PermissionModuleId;
  titleKey: I18nKey;
  options: readonly ScreenKey[];
  actions: readonly CapabilityKey[];
}

/**
 * Catálogo de módulos, opciones y acciones que se asignan a un perfil (research R-04).
 * Lo usan Perfiles, `me.ts` y el menú; el orden es el del menú real. Cada `ScreenKey` aparece una sola vez (prueba).
 */
export const PERMISSION_MODULES: readonly PermissionModule[] = [
  { id: 'home', titleKey: 'nav.home', options: ['home'], actions: [] },
  { id: 'engine', titleKey: 'nav.group.engine', options: ['flows', 'requests'], actions: [] },
  { id: 'masters', titleKey: 'nav.group.masters', options: ASSIGNABLE_MASTER_KEYS, actions: [] },
  { id: 'audit', titleKey: 'nav.group.audit', options: ['history', 'integrity'], actions: [] },
  {
    id: 'security',
    titleKey: 'nav.group.security',
    options: ['users', 'profiles'],
    actions: ['cap.security.admin'],
  },
];

/** Opciones y acciones de un módulo, en orden. */
export function moduleKeys(module: PermissionModule): OptionKey[] {
  return [...module.options, ...module.actions];
}

/** Todas las claves asignables, en el orden del catálogo: las mismas 12 del catálogo del backend. */
export const CATALOG_KEYS: readonly OptionKey[] = PERMISSION_MODULES.flatMap(moduleKeys);

/** Clave de texto de una opción (pantalla → `nav.<clave>`, acción → `perm.<clave>`). */
export function optionLabelKey(key: OptionKey): string {
  return isScreenKey(key) ? `nav.${key}` : `perm.${key}`;
}

/** Clave de la ayuda de una acción; las pantallas no llevan ayuda. */
export function optionHintKey(key: OptionKey): string | null {
  return isScreenKey(key) ? null : `perm.${key}.hint`;
}

/** Módulos con al menos una opción o acción marcada. */
export function modulesOf(options: readonly OptionKey[]): PermissionModuleId[] {
  return PERMISSION_MODULES.filter((m) => moduleKeys(m).some((k) => options.includes(k))).map(
    (m) => m.id,
  );
}
