#!/usr/bin/env bash
# Valida el ciclo spec-kit de una feature antes de implementar (y, con --codigo, la trazabilidad del código).
# Uso: scripts/sdd/validar-spec.sh [specs/NNN-nombre] [--codigo] [--base main]
# Salida: resumen en consola + specs/NNN-nombre/validacion.md. Código de salida 1 si hay algún FAIL.
# Manual: docs/sdd/manual-ciclo-spec.md
set -uo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$ROOT" || exit 2

FEATURE_DIR=""; CHECK_CODE=0; BASE="main"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --codigo) CHECK_CODE=1 ;;
    --base) BASE="${2:-main}"; shift ;;
    -h|--help) sed -n '2,5p' "$0"; exit 0 ;;
    *) FEATURE_DIR="$1" ;;
  esac
  shift
done

BRANCH="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo '')"
if [[ -z "$FEATURE_DIR" ]]; then
  if [[ "$BRANCH" =~ (^|/)([0-9]{3})- ]]; then
    FEATURE_DIR="$(ls -d specs/"${BASH_REMATCH[2]}"-* 2>/dev/null | head -1)"
  fi
fi
if [[ -z "$FEATURE_DIR" || ! -d "$FEATURE_DIR" ]]; then
  echo "No se encontró la carpeta de la feature. Indícala: scripts/sdd/validar-spec.sh specs/NNN-nombre" >&2
  exit 2
fi
FEATURE_DIR="${FEATURE_DIR%/}"
FEATURE="$(basename "$FEATURE_DIR")"
SPEC="$FEATURE_DIR/spec.md"; PLAN="$FEATURE_DIR/plan.md"; TASKS="$FEATURE_DIR/tasks.md"
REPORT="$FEATURE_DIR/validacion.md"

FAILS=0; WARNS=0; ROWS=()
add() { # nivel id descripcion detalle
  local icon
  case "$1" in PASS) icon="✅";; WARN) icon="⚠️"; WARNS=$((WARNS+1));; FAIL) icon="❌"; FAILS=$((FAILS+1));; esac
  ROWS+=("| $icon $1 | $2 | $3 | ${4:-} |")
  printf '%-5s %-4s %s %s\n' "$1" "$2" "$3" "${4:+— $4}"
}
has()   { grep -Eq -- "$2" "$1" 2>/dev/null; }
count() { grep -Ec -- "$2" "$1" 2>/dev/null || true; }
lines() { grep -En -- "$2" "$1" 2>/dev/null | cut -d: -f1 | head -5 | paste -sd, -; }

echo "Validando $FEATURE (rama: ${BRANCH:-?})"
echo "------------------------------------------------------------"

# --- G: rama --------------------------------------------------------------
if [[ "$BRANCH" == "$FEATURE" ]]; then add PASS G1 "Rama coincide con la feature"
else add WARN G1 "Rama distinta de la feature" "rama '$BRANCH', feature '$FEATURE'"; fi

# --- S: spec.md -----------------------------------------------------------
if [[ ! -f "$SPEC" ]]; then
  add FAIL S1 "spec.md existe" "correr /speckit-specify"
else
  add PASS S1 "spec.md existe"
  if has "$SPEC" 'NEEDS CLARIFICATION'; then add FAIL S2 "Sin dudas abiertas" "líneas $(lines "$SPEC" 'NEEDS CLARIFICATION'); correr /speckit-clarify"
  else add PASS S2 "Sin dudas abiertas"; fi
  if has "$SPEC" '\[Brief Title\]|\[specific capability|ACTION REQUIRED|\[FEATURE NAME\]'; then
    add FAIL S3 "Sin texto de plantilla" "líneas $(lines "$SPEC" '\[Brief Title\]|\[specific capability|ACTION REQUIRED|\[FEATURE NAME\]')"
  else add PASS S3 "Sin texto de plantilla"; fi
  if has "$SPEC" '^## Clarifications|^## Aclaraciones'; then add PASS S4 "Se corrió /speckit-clarify"
  else add WARN S4 "No hay sección Clarifications" "confirmar que se corrió /speckit-clarify"; fi
  FR=$(count "$SPEC" 'FR-[0-9]{3}'); US=$(count "$SPEC" '^### User Story|^### Historia')
  if [[ "$FR" -gt 0 && "$US" -gt 0 ]]; then add PASS S5 "Requisitos e historias" "$FR menciones FR, $US historias"
  else add FAIL S5 "Requisitos e historias" "FR=$FR, historias=$US"; fi
  if has "$SPEC" 'SC-[0-9]{3}'; then add PASS S6 "Criterios de éxito medibles"
  else add WARN S6 "Faltan criterios de éxito (SC-###)"; fi
  TECH='Angular|RxJS|Vitest|jsdom|TypeScript|signals?|standalone|SCSS|Sass|npm|webpack|esbuild|HttpClient|NgRx'
  if has "$SPEC" "$TECH"; then add WARN S7 "Spec sin detalles técnicos" "líneas $(lines "$SPEC" "$TECH"); el cómo va en plan.md"
  else add PASS S7 "Spec sin detalles técnicos"; fi
fi

# --- P: plan.md -----------------------------------------------------------
if [[ ! -f "$PLAN" ]]; then
  add FAIL P1 "plan.md existe" "correr /speckit-plan"
else
  add PASS P1 "plan.md existe"
  PH='NEEDS CLARIFICATION|ACTION REQUIRED|\[e\.g\.,|\[###-feature-name\]'
  if has "$PLAN" "$PH"; then add FAIL P2 "Plan sin texto de plantilla ni dudas" "líneas $(lines "$PLAN" "$PH")"
  else add PASS P2 "Plan sin texto de plantilla ni dudas"; fi
  if ! has "$PLAN" '^## Constitution Check'; then
    add FAIL P3 "Sección Constitution Check" "no existe"
  else
    CC="$(awk '/^## Constitution Check/{f=1;next} /^## /{f=0} f' "$PLAN")"
    MISSING=()
    for p in I II III IV V VI VII VIII IX X; do
      grep -Eq "P-$p([^IVX]|$)" <<<"$CC" || MISSING+=("P-$p")
    done
    if [[ ${#MISSING[@]} -eq 0 ]]; then add PASS P3 "Constitution Check cubre P-I…P-X"
    else add FAIL P3 "Constitution Check cubre P-I…P-X" "faltan: ${MISSING[*]}"; fi
    if grep -Eqi 'FAIL|❌|no cumple|viola' <<<"$CC"; then
      CT="$(awk '/^## Complexity Tracking/{f=1;next} /^## /{f=0} f' "$PLAN" | grep -E '^\|' | grep -Ev '^\| *-|\[e\.g\.|Violation|Violación' || true)"
      if [[ -n "$CT" ]]; then add WARN P4 "Incumplimientos justificados" "requiere aprobación del arquitecto"
      else add FAIL P4 "Incumplimientos sin justificar" "llenar Complexity Tracking"; fi
    else add PASS P4 "Sin incumplimientos de la constitución"; fi
  fi
  for f in research.md data-model.md quickstart.md; do
    if [[ -f "$FEATURE_DIR/$f" ]]; then add PASS P5 "$f existe"; else add WARN P5 "$f no existe"; fi
  done
  if [[ -d "$FEATURE_DIR/contracts" && -n "$(ls -A "$FEATURE_DIR/contracts" 2>/dev/null)" ]]; then add PASS P6 "contracts/ con contenido"
  else add WARN P6 "contracts/ vacío o inexistente" "obligatorio si la feature expone o consume un contrato"; fi
fi

# --- T: tasks.md ----------------------------------------------------------
if [[ ! -f "$TASKS" ]]; then
  add FAIL T1 "tasks.md existe" "correr /speckit-tasks"
else
  add PASS T1 "tasks.md existe"
  NT=$(count "$TASKS" '^- \[[ xX]\] T[0-9]{3}')
  if [[ "$NT" -gt 0 ]]; then add PASS T2 "Tareas con formato" "$NT tareas"
  else add FAIL T2 "Tareas con formato '- [ ] T001 …'" "0 encontradas"; fi
  if has "$TASKS" '\[language\]|\[framework\]|per implementation plan|\[Entity'; then add FAIL T3 "Sin texto de plantilla" "líneas $(lines "$TASKS" '\[language\]|\[framework\]|per implementation plan|\[Entity')"
  else add PASS T3 "Sin texto de plantilla"; fi
  NOPATH=$(grep -E '^- \[[ xX]\] T[0-9]{3}' "$TASKS" | grep -Evc '/|\.ts|\.html|\.scss|\.mjs|\.json|\.ya?ml|\.md' || true)
  if [[ "$NOPATH" -eq 0 ]]; then add PASS T4 "Cada tarea indica archivo"
  else add WARN T4 "Tareas sin ruta de archivo" "$NOPATH tareas"; fi
  if grep -Eiq '^- \[[ xX]\] T[0-9]{3}.*(test|prueba)' "$TASKS"; then add PASS T5 "Hay tareas de pruebas"
  else add FAIL T5 "Hay tareas de pruebas" "P-VIII exige pruebas"; fi
  if [[ -f "$SPEC" ]]; then
    NUS=$(count "$SPEC" '^### User Story|^### Historia'); MISS=()
    for ((i=1;i<=NUS;i++)); do grep -q "\[US$i\]" "$TASKS" || MISS+=("US$i"); done
    if [[ ${#MISS[@]} -eq 0 ]]; then add PASS T6 "Todas las historias tienen tareas"
    else add WARN T6 "Historias sin tareas" "${MISS[*]}"; fi
  fi
fi

# --- C: checklists --------------------------------------------------------
if compgen -G "$FEATURE_DIR/checklists/*.md" >/dev/null; then
  OPEN=$(cat "$FEATURE_DIR"/checklists/*.md | grep -Ec '^- \[ \]' || true)
  if [[ "$OPEN" -eq 0 ]]; then add PASS C1 "Checklists completos"
  else add WARN C1 "Checklists con ítems abiertos" "$OPEN ítems"; fi
fi

# --- X: trazabilidad del código (--codigo) --------------------------------
if [[ $CHECK_CODE -eq 1 ]]; then
  if git rev-parse --verify -q "origin/$BASE" >/dev/null; then REF="origin/$BASE"
  elif git rev-parse --verify -q "$BASE" >/dev/null; then REF="$BASE"
  else REF=""; fi
  if [[ -z "$REF" ]]; then
    add WARN X1 "Trazabilidad del código" "no existe la rama base '$BASE'"
  else
    NOORIG=()
    while IFS= read -r f; do
      [[ -f "$f" ]] || continue
      head -40 "$f" | grep -Eq "Origen: specs/[0-9]{3}-[^/]+/spec\.md.*tasks\.md \(T[0-9]{3}" || NOORIG+=("$f")
    done < <(git diff --name-only --diff-filter=AM "$(git merge-base "$REF" HEAD)" -- 'src/*.ts' 'tools/*.mjs')
    if [[ ${#NOORIG[@]} -eq 0 ]]; then add PASS X1 "Archivos cambiados con línea Origen:"
    else add FAIL X1 "Archivos .ts sin línea Origen:" "${#NOORIG[@]}: ${NOORIG[*]:0:8}"; fi
    BAD=$(git log --format='%H %s%n%b%x00' "$REF"..HEAD | awk -v RS='\0' 'NF && !/Spec: [0-9]{3}-/ {n++} END{print n+0}')
    if [[ "$BAD" -eq 0 ]]; then add PASS X2 "Commits con trailer Spec:/Task:"
    else add WARN X2 "Commits sin trailer Spec:/Task:" "$BAD commits"; fi
  fi
fi

# --- Resultado ------------------------------------------------------------
if [[ $FAILS -gt 0 ]]; then RESULT="❌ NO LISTA — corregir los FAIL antes de /speckit-implement"
elif [[ $WARNS -gt 0 ]]; then RESULT="⚠️ LISTA CON OBSERVACIONES — revisar los WARN con el arquitecto"
else RESULT="✅ LISTA PARA IMPLEMENTAR"; fi

{
  echo "# Validación del ciclo — \`$FEATURE\`"
  echo
  echo "- Fecha: $(TZ=America/Guayaquil date '+%Y-%m-%d %H:%M %z')"
  echo "- Rama: \`${BRANCH:-?}\` · Commit: \`$(git rev-parse --short HEAD 2>/dev/null || echo '?')\`"
  echo "- Resultado: **$RESULT** ($FAILS FAIL, $WARNS WARN)"
  echo
  echo "| Estado | ID | Verificación | Detalle |"
  echo "|---|---|---|---|"
  printf '%s\n' "${ROWS[@]}"
  echo
  echo "## Siguiente paso con el agente"
  echo
  echo '```text'
  echo "/speckit-analyze"
  echo
  echo "Además de tu análisis, revisa $FEATURE_DIR contra .specify/memory/constitution.md (P-I…P-X)"
  echo "y contra este reporte ($REPORT). Para cada FAIL o WARN indica archivo, línea y la corrección"
  echo "propuesta. No modifiques archivos hasta que yo apruebe."
  echo '```'
} > "$REPORT"

echo "------------------------------------------------------------"
echo "$RESULT ($FAILS FAIL, $WARNS WARN)"
echo "Reporte: $REPORT"
echo "Siguiente paso: abre el agente y ejecuta el bloque 'Siguiente paso con el agente' del reporte."
[[ $FAILS -eq 0 ]]
