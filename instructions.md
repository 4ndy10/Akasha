Revisa y corrige tres puntos tras las pruebas en local de **Terminal Akasha**, manteniendo estrictamente **6 archivos `.js` en `api/`** y todos los secretos intactos (`/registro-akasha`, 5 clics en `Boletín`, 1 clic en el retrato grande de `Perfil`, `pase_salida.png` oculto, `/archivo-11` y `/bitacora-c` en el avatar de Wriothesley de las `01:59`).

### 1. Diagnóstico y robustez de `GET /api/case/sospechosos` (`api/case/[action].js`, `server/lib/ticketStore.js`, `server/dev.js`)

- Audita cómo `listTickets()` resuelve el origen de datos en `npm run dev` vs. producción:
  - Dime explícitamente en tu resumen si `server/dev.js` carga `.env`/`.env.local` (si existe) o si en local cae a `tickets.local.json`, y qué contenido/cantidad de tickets detectas en `tickets.local.json` (sin imprimir credenciales).
  - Revisa en `api/case/[action].js` que el cruce de `sospechoso` contra `server/data/accounts.json` normalice espacios y mayúsculas/minúsculas (e incluya también normalización opcional de acentos y comparación contra `nombre`, `nombreVisible` y `usuario` según las claves reales de `accounts.json`) y que soporte los encabezados reales devueltos por `list_tickets`.
  - Asegura que ante un error real al leer tickets (p. ej. fallo de GAS o JSON malformado), `GET /api/case/sospechosos` responda con error HTTP (`502`/`500`) y mensaje claro en lugar de devolver silenciosamente `{ suspects: [] }`, manteniendo el manejo de error con botón `Reintentar` en la pestaña `Sospechosos`.
  - Mantén las reglas estrictas de anonimato (`{ suspects: [{ nombre, avatar, motivos }] }`, omitiendo `excludeFromTickets === true` y sin exponer `id_ticket`, `fecha`, `usuario`, `faccion` ni `estado`).
  - No modifiques variables de entorno ni hardcodees `AKASHA_GAS_URL` o `AKASHA_GAS_SECRET`.

### 2. Corregir el scroll en `/registro-akasha` (`public/registro-akasha/index.html`)

- Revisa el layout de 2 columnas para que tanto el **panel de mensajes** (columna derecha) como la **lista de chats** (columna izquierda) permitan desplazarse hacia arriba y hacia abajo con rueda del ratón, trackpad y gesto táctil:
  - Usa `height: 100vh; height: 100dvh;` en la raíz/shell y `min-height: 0;` en **todos** los contenedores padres flex/grid entre el shell y las zonas con scroll.
  - Aplica `overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch;` únicamente a la lista de chats y al contenedor de mensajes (manteniendo fijas sus cabeceras y el pie decorativo `Registro de solo lectura`).
  - Asegura padding inferior suficiente para que el último mensaje, las reacciones y la tarjeta final (`⚠ Terminal Akasha · Nuevo inicio de sesión registrado.` en Gerencia o `Archivo cifrado · Última sincronización: 14/12/2032 02:04` en Blade) se lean completos al deslizar hasta abajo, tanto en escritorio como en móvil (`< 820px`).

### 3. Integrar el desbloqueo de `/archivo-11` dentro de la lista de `/registro-akasha` (`public/archivo-11/index.html` y `public/registro-akasha/index.html`)

- En **`public/archivo-11/index.html`**:
  - Conserva `/archivo-11` como puerta de acceso cifrado (`401` sin sesión, `locked: true` pide `BLADE ?` sin revelar a Blade).
  - En cuanto `POST /api/logs/archivo-11` devuelva éxito (emitiendo la cookie `akasha_archivo11`) **y también** cuando `GET /api/logs/archivo-11` ya responda `locked: false` (p. ej. si el usuario vuelve a entrar o al regresar automáticamente desde `/bitacora-c`), redirige de inmediato con `window.location.replace('/registro-akasha?chat=archivo-11')` en lugar de renderizar una vista de chat separada.
  - Evita que se destelle brevemente la interfaz independiente del chat antes de redirigir.
- En **`public/registro-akasha/index.html`**:
  - Al cargar, lee el parámetro `?chat=` de `window.location.search`.
  - Si `privateUnlocked === true` y `chat === 'archivo-11'`, resalta la fila de **`Blade`** en la barra lateral, carga automáticamente ese hilo en el panel derecho (`GET /api/logs/archivo-11`) y, en pantallas `< 820px`, abre directamente el panel de conversación para que el botón `←` regrese a la lista con ambos chats.
  - Si `privateUnlocked === false`, ignora `?chat=archivo-11`, no muestres ninguna pista de Blade y limpia la URL con `history.replaceState(null, '', '/registro-akasha')`.
  - Al cambiar manualmente entre `Gerencia` y `Blade` desde la barra lateral, actualiza la URL con `history.replaceState` (`/registro-akasha` vs. `/registro-akasha?chat=archivo-11`, solo si está desbloqueado) para conservar el chat activo al recargar.
  - Verifica que el avatar de **Wriothesley en las `01:59`** siga enlazando discretamente a `/bitacora-c` (`cursor: default`, sin tooltip ni efecto hover) dentro del panel integrado.

### 4. Verificación y registro

- Confirma que `api/` mantiene exactamente **6 archivos `.js`**.
- Actualiza `server/verify.js` para comprobar:
  1. Redirección a `/registro-akasha?chat=archivo-11` en `public/archivo-11/index.html` cuando `locked: false` o tras desbloquear.
  2. Lectura segura de `?chat=archivo-11` y reglas CSS de scroll (`min-height: 0` y `overflow-y: auto`) en `public/registro-akasha/index.html`.
  3. Respuesta de error adecuada en `GET /api/case/sospechosos` cuando falla el origen de tickets y cruce correcto contra los nombres reales de `accounts.json`.
  4. Cero spoilers en `dist/`.
- Ejecuta `npm run check` y `npm run build` confirmando que ambos pasan sin errores.
- Registra el resumen y el diagnóstico exacto de `Sospechosos` al final de `PENDING.md`, sin hacer `git commit` ni `git push`.
