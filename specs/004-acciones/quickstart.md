# Quickstart: validar Maestros — Acciones

Guía para comprobar la pantalla de extremo a extremo. Rutas y cuerpos en [contracts/actions-api.md](contracts/actions-api.md); modelo en [data-model.md](data-model.md).

## 1. Con simuladores (sin backend)

```bash
# useMocks: true en src/environments/environment.development.ts
npm start
```

1. Abrir `http://localhost:4200`, iniciar sesión y entrar a **Maestros → Acciones**.
2. La tabla muestra 5 acciones ordenadas por severidad; el contador dice «5 registros vigentes»; filtrar por «ECA» deja 1 («1 registro vigente»).
3. «Editar» abre el panel lateral con el código bloqueado; cambiar la severidad a una ya usada muestra «La severidad N ya está asignada a X».
4. Crear una acción con comentario: aparece «Solicitud N creada · no rige hasta su aprobación» y la fila muestra «Cambio pendiente · N».
5. «Desactivar» sobre una acción en uso muestra «No se puede desactivar X» con la lista; sobre una libre pide confirmar y crea la solicitud.

## 2. Pruebas automáticas

```bash
npm run test:ci        # todas deben pasar; cobertura ≥ 80 % en features/masters/actions
npm run lint:structure # cuatro archivos por componente
npm run build          # y comprobar que dist/ no contiene simuladores
bash scripts/sdd/validar-spec.sh specs/004-acciones
bash scripts/sdd/validar-spec.sh --codigo --base main
```

## 3. Contra dev (backend real, lo hace una persona con sesión)

```bash
# useMocks: false en src/environments/environment.development.ts (el proxy apunta al gateway)
npm start
```

1. Iniciar sesión y abrir **Acciones**: la tabla carga sin el aviso «No fue posible cargar los maestros» (SC-005).
2. Comparar con `GET /actions` (mismas acciones, color y detiene).
3. «Desactivar» una acción en uso: la lista coincide con `GET /actions/{code}/usage`; no queda ninguna solicitud nueva.
4. Crear una solicitud con comentario y comprobar en red que el `POST /change-requests` responde `201`; la fila muestra la marca y no ofrece otro cambio.
5. Cancelar o rechazar la solicitud de prueba desde el backend al terminar (el portal aún no cancela contra el servicio real).

## Resultado de la prueba contra dev (2026-12-02)

- La tabla cargó con las 5 acciones reales de dev (C, D, E, B, R), sin el aviso «No fue posible cargar los maestros» (SC-005).
- «Desactivar» sobre `C · COBIS` mostró «No se puede desactivar C» con 13 resultados de políticas (por ejemplo `PA-001 (Cumple) · 1 / 1 · v2 Publicada`) y no creó ninguna solicitud (SC-003).
- «Editar» sobre `D · SIN DATO` con un comentario creó la **solicitud 23** (`POST /change-requests`, 201): la fila muestra «Cambio pendiente · 23» y sus acciones quedan deshabilitadas (SC-002, SC-004).
- Pendiente: cancelar o rechazar la solicitud 23 desde el backend, porque el portal aún no cancela contra el servicio real.
