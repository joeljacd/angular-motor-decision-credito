<#
.SYNOPSIS
  Valida el ciclo spec-kit de una feature antes de implementar (y, con -Codigo, la trazabilidad del código).
.EXAMPLE
  ./scripts/sdd/validar-spec.ps1                         # detecta la feature por la rama NNN-nombre
  ./scripts/sdd/validar-spec.ps1 specs/002-motor-reglas -Codigo -Base main
.NOTES
  Salida: resumen en consola + specs/NNN-nombre/validacion.md. Código de salida 1 si hay algún FAIL.
  Requiere PowerShell 7 (pwsh). Manual: docs/sdd/manual-ciclo-spec.md
#>
[CmdletBinding()]
param(
  [Parameter(Position = 0)][string]$FeatureDir = '',
  [switch]$Codigo,
  [string]$Base = 'main'
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$root = (git rev-parse --show-toplevel 2>$null)
if (-not $root) { $root = (Get-Location).Path }
Set-Location $root

$branch = (git rev-parse --abbrev-ref HEAD 2>$null)
if (-not $FeatureDir -and $branch -match '^(\d{3})-') {
  $FeatureDir = (Get-ChildItem -Directory -Path "specs/$($Matches[1])-*" -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
}
if (-not $FeatureDir -or -not (Test-Path $FeatureDir -PathType Container)) {
  Write-Error 'No se encontró la carpeta de la feature. Indícala: ./scripts/sdd/validar-spec.ps1 specs/NNN-nombre'
  exit 2
}
$FeatureDir = (Resolve-Path $FeatureDir).Path.TrimEnd('\', '/')
$feature = Split-Path $FeatureDir -Leaf
$rel = "specs/$feature"
$spec = Join-Path $FeatureDir 'spec.md'; $plan = Join-Path $FeatureDir 'plan.md'; $tasks = Join-Path $FeatureDir 'tasks.md'
$report = Join-Path $FeatureDir 'validacion.md'

$script:fails = 0; $script:warns = 0; $script:rows = [System.Collections.Generic.List[string]]::new()
function Add-Check([string]$Level, [string]$Id, [string]$Text, [string]$Detail = '') {
  $icon = @{ PASS = '✅'; WARN = '⚠️'; FAIL = '❌' }[$Level]
  if ($Level -eq 'WARN') { $script:warns++ } elseif ($Level -eq 'FAIL') { $script:fails++ }
  $script:rows.Add("| $icon $Level | $Id | $Text | $Detail |")
  $color = @{ PASS = 'Green'; WARN = 'Yellow'; FAIL = 'Red' }[$Level]
  $suffix = if ($Detail) { " — $Detail" } else { '' }
  Write-Host ("{0,-5} {1,-4} {2}{3}" -f $Level, $Id, $Text, $suffix) -ForegroundColor $color
}
function Get-Lines([string]$Path) { if (Test-Path $Path) { Get-Content -LiteralPath $Path -Encoding UTF8 } else { @() } }
function Find-Lines([string[]]$Content, [string]$Pattern) {
  $n = for ($i = 0; $i -lt $Content.Count; $i++) { if ($Content[$i] -match $Pattern) { $i + 1 } }
  (@($n) | Select-Object -First 5) -join ','
}
function Get-Section([string[]]$Content, [string]$Header) {
  $out = @(); $in = $false
  foreach ($l in $Content) {
    if ($l -match "^## $Header") { $in = $true; continue }
    if ($in -and $l -match '^## ') { break }
    if ($in) { $out += $l }
  }
  $out
}

Write-Host "Validando $feature (rama: $branch)"
Write-Host ('-' * 60)

# --- G: rama --------------------------------------------------------------
if ($branch -eq $feature) { Add-Check PASS G1 'Rama coincide con la feature' }
else { Add-Check WARN G1 'Rama distinta de la feature' "rama '$branch', feature '$feature'" }

# --- S: spec.md -----------------------------------------------------------
$S = @(Get-Lines $spec)
if (-not (Test-Path $spec)) { Add-Check FAIL S1 'spec.md existe' 'correr /speckit-specify' }
else {
  Add-Check PASS S1 'spec.md existe'
  if ($S -match 'NEEDS CLARIFICATION') { Add-Check FAIL S2 'Sin dudas abiertas' "líneas $(Find-Lines $S 'NEEDS CLARIFICATION'); correr /speckit-clarify" }
  else { Add-Check PASS S2 'Sin dudas abiertas' }
  $ph = '\[Brief Title\]|\[specific capability|ACTION REQUIRED|\[FEATURE NAME\]'
  if ($S -match $ph) { Add-Check FAIL S3 'Sin texto de plantilla' "líneas $(Find-Lines $S $ph)" } else { Add-Check PASS S3 'Sin texto de plantilla' }
  if ($S -match '^## (Clarifications|Aclaraciones)') { Add-Check PASS S4 'Se corrió /speckit-clarify' }
  else { Add-Check WARN S4 'No hay sección Clarifications' 'confirmar que se corrió /speckit-clarify' }
  $fr = @($S -match 'FR-\d{3}').Count; $us = @($S -match '^### (User Story|Historia)').Count
  if ($fr -gt 0 -and $us -gt 0) { Add-Check PASS S5 'Requisitos e historias' "$fr menciones FR, $us historias" }
  else { Add-Check FAIL S5 'Requisitos e historias' "FR=$fr, historias=$us" }
  if ($S -match 'SC-\d{3}') { Add-Check PASS S6 'Criterios de éxito medibles' } else { Add-Check WARN S6 'Faltan criterios de éxito (SC-###)' }
  $tech = 'Angular|RxJS|Vitest|jsdom|TypeScript|signals?|standalone|SCSS|Sass|npm|webpack|esbuild|HttpClient|NgRx'
  if ($S -match $tech) { Add-Check WARN S7 'Spec sin detalles técnicos' "líneas $(Find-Lines $S $tech); el cómo va en plan.md" }
  else { Add-Check PASS S7 'Spec sin detalles técnicos' }
}

# --- P: plan.md -----------------------------------------------------------
$P = @(Get-Lines $plan)
if (-not (Test-Path $plan)) { Add-Check FAIL P1 'plan.md existe' 'correr /speckit-plan' }
else {
  Add-Check PASS P1 'plan.md existe'
  $ph = 'NEEDS CLARIFICATION|ACTION REQUIRED|\[e\.g\.,|\[###-feature-name\]'
  if ($P -match $ph) { Add-Check FAIL P2 'Plan sin texto de plantilla ni dudas' "líneas $(Find-Lines $P $ph)" }
  else { Add-Check PASS P2 'Plan sin texto de plantilla ni dudas' }
  if (-not ($P -match '^## Constitution Check')) { Add-Check FAIL P3 'Sección Constitution Check' 'no existe' }
  else {
    $cc = (Get-Section $P 'Constitution Check') -join "`n"
    $missing = @('I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X') | Where-Object { $cc -notmatch "P-$_([^IVX]|$)" } | ForEach-Object { "P-$_" }
    if (-not $missing) { Add-Check PASS P3 'Constitution Check cubre P-I…P-X' }
    else { Add-Check FAIL P3 'Constitution Check cubre P-I…P-X' "faltan: $($missing -join ' ')" }
    if ($cc -match '(?i)FAIL|❌|no cumple|viola') {
      $ct = @(Get-Section $P 'Complexity Tracking' | Where-Object { $_ -match '^\|' -and $_ -notmatch '^\| *-|\[e\.g\.|Violation|Violación' })
      if ($ct.Count -gt 0) { Add-Check WARN P4 'Incumplimientos justificados' 'requiere aprobación del arquitecto' }
      else { Add-Check FAIL P4 'Incumplimientos sin justificar' 'llenar Complexity Tracking' }
    }
    else { Add-Check PASS P4 'Sin incumplimientos de la constitución' }
  }
  foreach ($f in 'research.md', 'data-model.md', 'quickstart.md') {
    if (Test-Path (Join-Path $FeatureDir $f)) { Add-Check PASS P5 "$f existe" } else { Add-Check WARN P5 "$f no existe" }
  }
  $contracts = Join-Path $FeatureDir 'contracts'
  if ((Test-Path $contracts) -and (Get-ChildItem $contracts -File -ErrorAction SilentlyContinue)) { Add-Check PASS P6 'contracts/ con contenido' }
  else { Add-Check WARN P6 'contracts/ vacío o inexistente' 'obligatorio si la feature expone o consume un contrato' }
}

# --- T: tasks.md ----------------------------------------------------------
$T = @(Get-Lines $tasks)
if (-not (Test-Path $tasks)) { Add-Check FAIL T1 'tasks.md existe' 'correr /speckit-tasks' }
else {
  Add-Check PASS T1 'tasks.md existe'
  $taskLines = @($T | Where-Object { $_ -match '^- \[[ xX]\] T\d{3}' })
  if ($taskLines.Count -gt 0) { Add-Check PASS T2 'Tareas con formato' "$($taskLines.Count) tareas" }
  else { Add-Check FAIL T2 "Tareas con formato '- [ ] T001 …'" '0 encontradas' }
  $ph = '\[language\]|\[framework\]|per implementation plan|\[Entity'
  if ($T -match $ph) { Add-Check FAIL T3 'Sin texto de plantilla' "líneas $(Find-Lines $T $ph)" } else { Add-Check PASS T3 'Sin texto de plantilla' }
  $noPath = @($taskLines | Where-Object { $_ -notmatch '/|\.ts|\.html|\.scss|\.mjs|\.json|\.ya?ml|\.md' }).Count
  if ($noPath -eq 0) { Add-Check PASS T4 'Cada tarea indica archivo' } else { Add-Check WARN T4 'Tareas sin ruta de archivo' "$noPath tareas" }
  if ($taskLines -match '(?i)test|prueba') { Add-Check PASS T5 'Hay tareas de pruebas' } else { Add-Check FAIL T5 'Hay tareas de pruebas' 'P-VIII exige pruebas' }
  if (Test-Path $spec) {
    $nus = @($S -match '^### (User Story|Historia)').Count
    $miss = 1..([Math]::Max($nus, 1)) | Where-Object { $nus -ge $_ -and -not ($T -match "\[US$_\]") } | ForEach-Object { "US$_" }
    if (-not $miss) { Add-Check PASS T6 'Todas las historias tienen tareas' } else { Add-Check WARN T6 'Historias sin tareas' ($miss -join ' ') }
  }
}

# --- C: checklists --------------------------------------------------------
$checklists = @(Get-ChildItem (Join-Path $FeatureDir 'checklists') -Filter *.md -File -ErrorAction SilentlyContinue)
if ($checklists.Count -gt 0) {
  $open = @($checklists | ForEach-Object { Get-Content $_.FullName -Encoding UTF8 } | Where-Object { $_ -match '^- \[ \]' }).Count
  if ($open -eq 0) { Add-Check PASS C1 'Checklists completos' } else { Add-Check WARN C1 'Checklists con ítems abiertos' "$open ítems" }
}


# --- X: trazabilidad del código (-Codigo) ---------------------------------
if ($Codigo) {
  $ref = $null
  foreach ($r in "origin/$Base", $Base) { git rev-parse --verify -q $r *> $null; if ($LASTEXITCODE -eq 0) { $ref = $r; break } }
  if (-not $ref) { Add-Check WARN X1 'Trazabilidad del código' "no existe la rama base '$Base'" }
  else {
    $mb = (git merge-base $ref HEAD)
    $changed = @(git diff --name-only --diff-filter=AM $mb -- 'src/*.ts' 'tools/*.mjs')
    $noOrig = @($changed | Where-Object { (Test-Path $_) -and -not ((Get-Content $_ -TotalCount 30 -Encoding UTF8) -match 'Origen: specs/\d{3}-[^/]+/spec\.md.*tasks\.md \(T\d{3}') })
    if ($noOrig.Count -eq 0) { Add-Check PASS X1 'Archivos cambiados con línea Origen:' }
    else { Add-Check FAIL X1 'Archivos sin línea Origen:' "$($noOrig.Count): $(($noOrig | Select-Object -First 8) -join ' ')" }
    $bodies = (git log --format='%B%x00' "$ref..HEAD") -join "`n" -split "`0" | Where-Object { $_.Trim() }
    $bad = @($bodies | Where-Object { $_ -notmatch 'Spec: \d{3}-' }).Count
    if ($bad -eq 0) { Add-Check PASS X2 'Commits con trailer Spec:/Task:' } else { Add-Check WARN X2 'Commits sin trailer Spec:/Task:' "$bad commits" }
  }
}

# --- Resultado ------------------------------------------------------------
$result = if ($script:fails -gt 0) { '❌ NO LISTA — corregir los FAIL antes de /speckit-implement' }
elseif ($script:warns -gt 0) { '⚠️ LISTA CON OBSERVACIONES — revisar los WARN con el arquitecto' }
else { '✅ LISTA PARA IMPLEMENTAR' }

$tz = try { [TimeZoneInfo]::FindSystemTimeZoneById('America/Guayaquil') } catch { [TimeZoneInfo]::FindSystemTimeZoneById('SA Pacific Standard Time') }
$now = [TimeZoneInfo]::ConvertTime([DateTimeOffset]::Now, $tz).ToString('yyyy-MM-dd HH:mm zzz')
$commit = (git rev-parse --short HEAD 2>$null)
$md = @(
  "# Validación del ciclo — ``$feature``", '',
  "- Fecha: $now",
  "- Rama: ``$branch`` · Commit: ``$commit``",
  "- Resultado: **$result** ($($script:fails) FAIL, $($script:warns) WARN)", '',
  '| Estado | ID | Verificación | Detalle |', '|---|---|---|---|'
) + $script:rows + @(
  '', '## Siguiente paso con el agente', '', '```text', '/speckit-analyze', '',
  "Además de tu análisis, revisa $rel contra .specify/memory/constitution.md (P-I…P-X)",
  "y contra este reporte ($rel/validacion.md). Para cada FAIL o WARN indica archivo, línea y la corrección",
  'propuesta. No modifiques archivos hasta que yo apruebe.', '```'
)
Set-Content -LiteralPath $report -Value $md -Encoding utf8

Write-Host ('-' * 60)
Write-Host "$result ($($script:fails) FAIL, $($script:warns) WARN)"
Write-Host "Reporte: $rel/validacion.md"
Write-Host "Siguiente paso: abre el agente y ejecuta el bloque 'Siguiente paso con el agente' del reporte."
if ($script:fails -gt 0) { exit 1 } else { exit 0 }
