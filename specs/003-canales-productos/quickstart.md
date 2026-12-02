# Quickstart: validar Maestros — Canales y productos

**Spec**: [spec.md](spec.md) · **Contrato**: [contracts/channels-products-api.md](contracts/channels-products-api.md) · **Datos**: [data-model.md](data-model.md)

## Prerrequisitos

- `npm install` y la rama `003-canales-productos`.
- Para el paso 2: `ng serve` con `useMocks: false` en `src/environments/environment.development.ts` (el proxy de `proxy.conf.json` ya apunta al gateway) y
  una persona con pre-alta, perfil con la opción «Canales y productos» y la capacidad *Solicitar*.

## 1. Con simuladores (sin backend)

1. `useMocks: true` en `environment.development.ts` y `npm start`; entra con un usuario de demostración que pueda solicitar.
2. Abre **Maestros → Canales y productos**: ves las pestañas **Canales**, **Productos** y **Canal–producto** con su total.
3. En Canales: la tabla muestra Código, Nombre, Habilitado y **Versiones**; filtra por texto y por estado; «+ Canal» con código `ab` → «Código de 1 a 4 dígitos»; con un código ya existente → «Ese código ya existe»;
   con nombre de 101 caracteres → «Máximo 100 caracteres». Con datos válidos, la solicitud se crea, aparece el aviso con su número y la fila nueva **no**
   aparece (no rige hasta su aprobación).
4. «Editar» un canal: se abre un **panel lateral** (entra por la derecha, con encabezado y pie fijos) que trae el aviso «Este cambio no rige hasta que otro aprobador lo apruebe.», el código bloqueado, el nombre y la casilla «Habilitado», el «Comentario para el aprobador» (con el aviso de que todavía no se guarda mientras `features.requestComment` esté apagado) y el botón «Crear solicitud de cambio». «Solicitar deshabilitar» y «Solicitar habilitar» piden confirmación. En un canal o producto **sin versiones** aparece «Solicitar eliminar» (en vez de deshabilitar): al pulsarlo se abre el aviso «en construcción» y no se crea ninguna solicitud.
5. Un elemento con solicitud pendiente muestra la marca **«cambio pendiente»** (sin enlace); al pasar el cursor o con Tab muestra número, solicitante y
   fecha, y sus acciones quedan deshabilitadas.
6. Pestaña **Canal–producto**: una celda apagada de una combinación que nunca existió pide un alta; una deshabilitada pide habilitar; una encendida pide
   deshabilitar. Las celdas de un canal o producto deshabilitado están atenuadas y bloqueadas.
7. Con un usuario sin la capacidad *Solicitar*: se ven los datos y las acciones de cambio están deshabilitadas con el motivo.
8. Solo con teclado: Tab recorre pestañas, tabla y matriz; Espacio acciona un interruptor y se anuncia «canal / producto».

9. Fechas: toda fecha de la pantalla (detalle de «cambio pendiente») sale como dd/MM/yyyy (con hora, dd/MM/yyyy HH:mm). Cambia `dateFormat` en
   `environment.development.ts` a `yyyy-MM-dd`, recarga y comprueba que cambia en todos los lugares; devuélvelo a `dd/MM/yyyy`.
   En «Información de sesión» el inicio de sesión sale también en dd/MM/yyyy HH:mm.

## 2. Contra dev (backend real)

1. `useMocks: false`, `npm start`, inicia sesión con tu usuario del AD.
2. Abre Maestros → Canales y productos: los tres listados cargan (sin errores en consola); confirma que los canales y productos coinciden con el servicio
   (en Fase 1: canal `1 Solicitudes Web`, producto `1 Auto Plan`, combinación `1/1` habilitada). Los nombres de campos ya se verificaron el 2026-12-01 (research R-4).
3. Pide deshabilitar un producto de prueba: se crea la solicitud (`201`), la marca «cambio pendiente» aparece al recargar y una segunda solicitud sobre el
   mismo elemento se rechaza con el aviso «ya hay una solicitud pendiente sobre este elemento» en el lugar del cambio, **sin** el diálogo global de conflicto, y la
   pantalla se recarga y muestra la marca (`BA-CRE-3512`).
4. Pide el alta de un canal con un código existente: el servicio responde `400` y el campo lo muestra.
5. La aprobación **no** se hace desde el portal (FR-015): otra persona con rol aprobador la decide por el servicio; al recargar, el cambio rige y la marca
   desaparece.

## 2b. Tiempos (SC-001 y SC-002, verificación manual)

Con una persona que no conozca la pantalla y cronómetro: encontrar el canal `1` o el producto `1` por código o nombre y decir si está habilitado en menos de
10 segundos desde que abre la pantalla (SC-001); pedir el alta de un canal en menos de 1 minuto y 3 pasos (SC-002). Anotar los tiempos aquí.

## 3. Calidad antes de cerrar

```bash
npm run lint:structure
npm run test:ci
npm run build
bash scripts/sdd/validar-spec.sh specs/003-canales-productos
bash scripts/sdd/validar-spec.sh --codigo --base main
```

La carpeta `src/app/features/masters/channels-products` cubre ≥ 80 % de líneas. La compilación de producción no incluye simuladores.
