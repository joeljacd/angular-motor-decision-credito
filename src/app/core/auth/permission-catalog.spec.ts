import { ES } from '../i18n/es';
import {
  CATALOG_KEYS,
  moduleKeys,
  modulesOf,
  optionHintKey,
  optionLabelKey,
  PERMISSION_MODULES,
} from './permission-catalog';
import { CAPABILITY_KEYS, SCREEN_KEYS } from './permissions';
import { RETIRED_KEYS } from './permission-catalog';

// Origen: specs/002-modulo-seguridad/spec.md (FR-015) · tasks.md (T005, T042)

describe('catálogo de permisos', () => {
  it('son exactamente las 12 claves del catálogo del backend, en el orden del menú (T042)', () => {
    expect(CATALOG_KEYS).toEqual([
      'home', 'flows', 'requests', 'm-channels', 'm-actions', 'm-parameters', 'm-catalogs',
      'history', 'integrity', 'users', 'profiles', 'cap.security.admin',
    ]);
    expect(CATALOG_KEYS).not.toContain('m-roles');
  });

  it('cada pantalla no retirada aparece en un solo módulo (mismo origen que el menú: SCREEN_KEYS)', () => {
    const options = PERMISSION_MODULES.flatMap((m) => m.options);
    expect([...options].sort()).toEqual(SCREEN_KEYS.filter((k) => !RETIRED_KEYS.includes(k)).sort());
    expect(new Set(options).size).toBe(options.length);
  });

  it('cada acción es una capacidad conocida y todas las capacidades están en el catálogo', () => {
    const actions = PERMISSION_MODULES.flatMap((m) => m.actions);
    expect([...actions].sort()).toEqual([...CAPABILITY_KEYS].sort());
    expect(PERMISSION_MODULES.find((m) => m.id === 'security')?.actions).toContain(
      'cap.security.admin',
    );
  });

  it('no hay claves repetidas y no quedan solicitar/aprobar como opciones (son roles del motor)', () => {
    expect(new Set(CATALOG_KEYS).size).toBe(CATALOG_KEYS.length);
    expect(CATALOG_KEYS).not.toContain('cap.request' as never);
    expect(CATALOG_KEYS).not.toContain('cap.approve' as never);
  });

  it('cada módulo, opción y acción tiene su texto en el diccionario', () => {
    const dict = ES as Record<string, string>;
    for (const m of PERMISSION_MODULES) {
      expect(dict[m.titleKey]).toBeTruthy();
      for (const key of moduleKeys(m)) expect(dict[optionLabelKey(key)]).toBeTruthy();
    }
    expect(dict[optionHintKey('cap.security.admin')!]).toBeTruthy();
    expect(optionHintKey('users')).toBeNull();
  });

  it('modulesOf devuelve los módulos con alguna opción marcada, en orden', () => {
    expect(modulesOf(['users', 'flows'])).toEqual(['engine', 'security']);
    expect(modulesOf(['cap.security.admin'])).toEqual(['security']);
    expect(modulesOf([])).toEqual([]);
  });
});
