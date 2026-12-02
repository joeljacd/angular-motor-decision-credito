// Origen: specs/004-acciones/spec.md (FR-013) · tasks.md (T002)
// Origen: specs/001-login/spec.md (FR-014, SC-004) · tasks.md (T007)
// Origen: specs/002-modulo-seguridad/spec.md (FR-010, SC-001) · tasks.md (T025, T033)
// Origen: specs/003-canales-productos/spec.md (FR-014) · tasks.md (T026)
// Regla de estructura: cada componente de las carpetas indicadas va en cuatro archivos con el mismo nombre
// (`.ts`, `.html`, `.scss` y `.spec.ts`), sin plantilla ni estilos en línea.
// Uso: node tools/check-component-files.mjs [carpeta ...]   (por defecto, las carpetas de `STRUCTURE_DIRS`)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Carpetas que ya cumplen la regla; se agregan a medida que se migran (specs 001, 002, 003 y 004). */
const STRUCTURE_DIRS = [
  'src/app/features/auth',
  'src/app/features/users',
  'src/app/features/profiles',
  'src/app/features/masters/channels-products',
  'src/app/features/masters/actions',
  'src/app/shared/ui/data/change-log',
  'src/app/shared/ui/data/pending-mark',
  'src/app/layout/dialogs',
];

const roots = process.argv.slice(2).length ? process.argv.slice(2) : STRUCTURE_DIRS;

function* tsFiles(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* tsFiles(path);
    else if (name.endsWith('.ts') && !name.endsWith('.spec.ts')) yield path;
  }
}

const problems = [];
for (const root of roots) {
  for (const file of tsFiles(root)) {
    const source = readFileSync(file, 'utf8');
    if (!source.includes('@Component(')) continue;
    const base = file.slice(0, -3);
    for (const ext of ['.html', '.scss', '.spec.ts']) {
      if (!existsSync(base + ext)) problems.push(`${relative('.', file)}: falta ${relative('.', base + ext)}`);
    }
    if (/\btemplate:\s*[`'"]/.test(source)) problems.push(`${relative('.', file)}: plantilla en línea (usar templateUrl)`);
    if (/\bstyles:\s*[`'"[]/.test(source)) problems.push(`${relative('.', file)}: estilos en línea (usar styleUrl)`);
  }
}

if (problems.length) {
  console.error('Estructura de componentes incumplida:\n' + problems.map((p) => '  - ' + p).join('\n'));
  process.exit(1);
}
console.log(`Estructura de componentes correcta en: ${roots.join(', ')}`);
