# Pendientes de contenido real — Terminal Akasha

Este archivo agrupa los datos provisionales pendientes antes de abrir el taller al público y conserva el registro literal de respuestas de la terminal.

## 1. Padrón cerrado de cuentas (`server/data/accounts.json`)
- Actualmente contiene solo 2 cuentas de prueba con sal aleatoria única y hash `crypto.scrypt` de 64 bytes: `StaffElaris2032` (`rol: "staff"`, `faccion: "Taller"`) y `PruebaPiloto2032` (`rol: "participante"`, `faccion: "Fireflies"`).
- Reemplazar o ampliar con el padrón definitivo usando `node server/hash-account.js <Usuario> <digitos> [participante|staff]` (nunca guardar contraseñas en claro ni códigos numéricos en este archivo ni en el repositorio).
- Agregar retratos reales en `public/assets/retratos/` cuando estén listos.
- Configurar `AKASHA_SESSION_SECRET` en las variables de entorno de Vercel (cadena aleatoria de al menos 32 bytes).

## 2. Subfases y calendario (`server/data/subphases.json`)
- Sustituir los textos, claves de desbloqueo (`unlockKey`) y fechas opcionales (`releaseAt` en ISO-8601 UTC) de las subfases provisionales (`subfase-1`, `subfase-2`, `subfase-3`).
- Asociar las pruebas gráficas definitivas en `public/assets/evidencias/` y retratos en `public/assets/retratos/`.

## 3. Regla obligatoria de cierre (`server/data/closure.json`)
- Reemplazar `requiredSuspectId` y `requiredNodeIds` por la combinación definitiva de sospechoso + evidencias/objetos requeridos para emitir el ticket.
- Ajustar `cooldownSeconds` si prefieres otro valor dentro del rango de 30–60 s (actualmente `45`).

## 4. Mantenimiento operativo
- Refrescar `graphify` tras cada cambio estructural usando el paquete local instalado (sin ejecutar scripts remotos sin mostrar antes qué hacen).
- Decidir si `graphify-out/` se agrega a `.gitignore` o se conserva versionado.

---

## Auditoría completa del contexto del sistema

### 1. Especificaciones generales

- **Stack sin frameworks ni dependencias externas (`package.json`)**: cliente en HTML/CSS/JavaScript ES modules nativo (`public/index.html`, `src/main.js`, `src/styles/base.css`, `src/views/**`, `src/modules/**`) y backend en funciones serverless de Vercel en Node.js ESM (`api/**/*.js`) apoyadas únicamente en módulos nativos (`node:crypto`, `node:fs`, `node:path`, `node:http`, `node:url`).
- **Frontera estricta entre código público y datos privados (`vercel.json`, `server/build-static.js`, `server/dev.js`)**:
  - En despliegue Vercel, `node server/build-static.js` genera `dist/` copiando únicamente `public/`, `src/` y `data/` (omitiendo `.gitkeep`, `server/` y `api/`). Los archivos sensibles de `server/data/**` se empaquetan exclusivamente dentro de las funciones `api/**/*.js` mediante `includeFiles`.
  - En desarrollo local (`npm run dev`), `server/dev.js` escucha en dual-stack (`localhost` IPv6/IPv4 y `127.0.0.1`), despacha `/api/*` contra los handlers reales de `api/` y bloquea cualquier acceso a `/server/*` devolviendo `404`.
- **Interfaz responsiva y accesible (`src/styles/base.css`, `src/views/cuaderno/cuaderno.js`)**:
  - Escritorio: cuaderno físico abierto con tapa verde esmeralda (`#0E6E5F` / `#0A5247`), lomo de 6 anillas y 5 pestañas fijas con etiqueta completa, `aria-label` y `title` (`Boletín`, `Evidencias`, `Sospechosos`, `Nubes de decisión`, `Decodificador`). Al abrir `Nubes de decisión`, el lienzo se expande al pliego completo.
  - Móvil (`< 900 px`): libreta vertical con pestañas desplazables en la zona superior y tablero táctil por tarjetas en `Nubes de decisión`.
  - Tokens de acentuación: acento principal base y fallback neutro (`Taller`) en verde esmeralda (`#0E6E5F`, hover/borde `#0A5247`, tinte suave `rgba(14, 110, 95, 0.14)`, acento sobre mesa oscura `#34A895`), conservando acentos propios para `Fireflies` (`#B87A1E`), `Lumoni` (`#2E6F64`) y `Lostwings` (`#3F6280`).
  - Tipografías locales en `public/fonts/` (`@font-face` con `font-display: swap` y precargas `<link rel="preload">` en `public/index.html`): `denora.otf` para `h1` y cabecera, `relationship-of-melodrame.ttf` para cuerpo (`1.15rem` escritorio / `1.08rem` móvil, `line-height: 1.6`), `worldstar.ttf` para subtítulos, pestañas, etiquetas y botones, y `terminal-16-unicode.ttf` (`unicode-range: U+0020-00FF`) con respaldo `Segoe UI Symbol`/monoespaciada para códigos, decodificador y Braille Unicode.
  - Idioma y accesibilidad: español en *sentence case*, enlace de salto al contenido principal, `:focus-visible`, `aria-live="polite"`, `prefers-reduced-motion`, `tabular-nums`, sin referencias a nombres de evento ni títulos de misterio.
- **Integridad de recursos visuales (`public/assets/`, `public/favicon.png`, `assets-originales/`)**:
  - `public/assets/evidencias/0.png` se sirve intacto byte a byte en PNG para conservar su bloque `eXIf` de 842 bytes con pistas codificadas (binario y Morse).
  - Emblema principal generado con transparencia limpia sin halo oscuro desde `assets-originales/Random Stuff.png` hacia `public/assets/texturas/emblema-akasha.webp` (`512×512`) y `public/favicon.png` (`128×128`), presente en acceso, cabecera del cuaderno y tarjeta visual del ticket (sin alterar el texto copiable para Discord).
  - Los 4 marcos/polaroids sin metadatos propios se convirtieron a WebP optimizado dentro de `public/assets/`, conservando sus originales y los `.zip` de tipografías fuera de `public/` en `assets-originales/`.

### 2. Objetivos complejos que resuelve la página

1. **Control de acceso y anti-spoilers sin base de datos**: protege el padrón (`server/data/accounts.json`), las subfases futuras (`server/data/subphases.json`) y la regla obligatoria de cierre (`server/data/closure.json`) sin requerir base de datos externa, usando cookies `HttpOnly` firmadas por HMAC-SHA256 en servidor.
2. **Progresión secuencial combinada con calendario y rol `staff`**: permite programar liberaciones por fecha/hora ISO-8601 (`releaseAt`) sin excluir a quien ingrese tarde (recorre las subfases liberadas en orden por clave) y habilita a cuentas con `rol: "staff"` para adelantar fechas o inspeccionar subfases futuras en solo lectura sin filtrar controles ni metadatos a cuentas `participante`.
3. **Decodificador autónomo y desacoplado (`src/modules/decodificador/`)**: soporta 5 métodos manuales en vivo (Base64 UTF-8, César A–Z de 26 letras preservando `Ñ`/tildes con tabla rápida de los 25 desplazamientos, Morse ITU, binario de 8 bits ASCII/UTF-8 y Braille Unicode español con rejilla clicable de 6 puntos), sin listas de claves ni acoplamiento al progreso del caso.
4. **Grafo interactivo dual (`src/modules/nubes/view.js`)**: alimenta automáticamente nodos tipados (`pista`, `objeto`, `sospechoso`) a partir de las subfases abiertas, permite trazado libre de enlaces con etiqueta opcional sin calificar hipótesis en curso y comparte el mismo formato de datos entre el lienzo arrastrable con zoom de escritorio y las tarjetas táctiles origen/destino de móvil.
5. **Validación de cierre con enfriamiento persistente y ticket verificable (`api/case/close.js`, `src/modules/ticket/view.js`)**: valida asociaciones obligatorias como conjunto exacto (independiente del orden), impone un enfriamiento firmado en cookie `HttpOnly` tras fallo (45 s por defecto) con mensaje genérico y emite un código corto firmado en servidor (`AK-XXXX-XXXX-XXXX`) copiable para Discord que delata ediciones manuales.

### 3. Procesos paso a paso al entrar por primera vez a la página

1. **Carga inicial del documento (`GET /`)**:
   - El servidor entrega `public/index.html`, que precarga fuentes (`Newsreader`, `IBM Plex Sans`, `IBM Plex Mono`), aplica `src/styles/base.css` y ejecuta `src/main.js` como módulo ES mientras muestra `Cargando terminal…`.
2. **Comprobación silenciosa de sesión (`bootstrap()` en `src/main.js`)**:
   - Se dispara `GET /api/auth/session` con `credentials: 'same-origin'` y `cache: 'no-store'`.
   - En la primera visita no existe `akasha_session`; el backend responde `401` y el cliente invoca `mountLogin()`, renderizando el formulario de acceso (`src/views/acceso/acceso.js`) con el marco oval de perfil.
3. **Envío de credenciales (`POST /api/auth/login`)**:
   - El cliente valida que usuario y contraseña no estén vacíos, deshabilita el botón (`Verificando acceso…`) y envía el JSON al endpoint.
   - Si el servidor devuelve `401` o `429`, el mensaje se muestra inline en `aria-live="polite"` y el foco regresa al campo de contraseña.
   - Si responde `200`, el navegador almacena la cookie `HttpOnly` `akasha_session` y el cliente llama inmediatamente a `openNotebook(res.user)`.
4. **Hidratación del cuaderno (`GET /api/case/state` + lectura de `localStorage`)**:
   - `openNotebook` solicita `GET /api/case/state` (enviando automáticamente `akasha_session` y, si existe, `akasha_progress` y `akasha_close_cd`).
   - Si `/api/case/state` fallara (por ejemplo, si el navegador bloqueara cookies), `openNotebook` devuelve el error explícito al formulario en lugar de rebotar silenciosamente en bucle.
   - Con estado `200`, `renderCuaderno` carga el espacio de trabajo local `akasha:v1:<usuario>`, aplica el tema visual de facción (`data-faccion`), muestra el perfil (con fallback automático a iniciales si un retrato no existe), pinta el resumen de subfases abiertas y monta la pestaña activa (`boletin` en primera entrada).
5. **Trabajo en el cuaderno y desbloqueo progresivo (`POST /api/case/unlock`)**:
   - El usuario revisa el boletín (incluyendo la descarga del PNG original `0.png`), evidencias, fichas de sospechosos, el decodificador y el grafo de nubes.
   - Al ingresar una clave en el bloque de progreso, `POST /api/case/unlock` valida en orden la siguiente subfase bloqueada; si coincide, actualiza la cookie firmada `akasha_progress` y devuelve el estado ampliado para re-renderizar automáticamente nuevas páginas y nuevos nodos en el grafo.
6. **Cierre del caso y emisión del ticket (`POST /api/case/close`)**:
   - Desde la barra superior se abre el diálogo `<dialog data-dialog="closure">`. Mientras falten subfases, muestra el estado bloqueado.
   - Con todas las subfases abiertas, habilita el formulario estructurado (sospechoso + casillas de evidencias/objetos + justificación breve opcional). Tras validación exitosa en servidor, muestra la tarjeta verificada con hora UTC y local (`Intl.DateTimeFormat`), código `AK-XXXX-XXXX-XXXX` y botón `Copiar texto para Discord`.
7. **Cierre de sesión (`POST /api/auth/logout`)**:
   - Expira `akasha_session` (`Max-Age=0`) en servidor y devuelve la interfaz a `mountLogin()`, permitiendo probar otra cuenta en el mismo navegador.

### 4. Elementos ocultos en el backend: autorizaciones y validaciones simultáneas

- **Gestión del secreto de firma (`getSecret()` en `server/lib.js`)**:
  - Prioriza `process.env.AKASHA_SESSION_SECRET` (mínimo 16 caracteres).
  - En producción (`VERCEL_ENV !== 'development'` o `NODE_ENV === 'production'`), si falta la variable lanza error explícito (fallo cerrado).
  - En local fuera de producción (`npm run dev` o `vercel dev` con `VERCEL_ENV=development`), genera un secreto efímero aleatorio de 32 bytes por proceso (`crypto.randomBytes(32).toString('hex')`) sin ningún secreto fijo en código.
- **Atributo `Secure` contextual (`isHttpsRequest(req)` en `server/lib.js`)**:
  - Evalúa `x-forwarded-proto`, `req.socket.encrypted` y el host de la solicitud. En HTTP local (`localhost`, `127.0.0.1`, `[::1]`) omite siempre `Secure` para que el navegador conserve las cookies; en HTTPS o despliegues de producción activa `Secure` junto con `HttpOnly` y `SameSite=Lax`.
- **Tres cookies firmadas `HttpOnly` (`<base64url(json)>.<base64url(hmacSha256)>`, verificación en tiempo constante con `crypto.timingSafeEqual` y control de `exp`)**:
  1. `akasha_session` (`Max-Age: 28800`, 8 h): `{ usuario, faccion, nombreVisible, avatar, rol, exp }`. Única fuente de autoridad para identidad y rol; cualquier parámetro de URL, cabecera o valor de `localStorage` que intente simular `rol: "staff"` se ignora.
  2. `akasha_progress` (`Max-Age: 2592000`, 30 días): `{ usuario, unlocked: [...], exp }`. Registra en servidor qué subfases validó esa cuenta.
  3. `akasha_close_cd` (`Max-Age: cooldownSeconds`, 45 s): `{ usuario, until, exp }`. Registra el enfriamiento de cierre firmado en el navegador para que sobreviva a recargas y a reinicios fríos de funciones serverless.
- **Validaciones que ocurren simultáneamente en cada endpoint**:
  - **`POST /api/auth/login`**: método HTTP (`405`) -> lectura acotada del cuerpo JSON (`readJsonBody`, máximo `16 KB`, `400`) -> comprobación de espera progresiva en memoria por clave `ip::usuario` (`429`; 0 s en los primeros 2 fallos, luego espera creciente hasta 60 s) -> búsqueda en `server/data/accounts.json` y verificación `crypto.scryptSync` con sal única de 16 bytes y comparación constante (`401` genérico para evitar enumeración de usuarios) -> normalización de rol (`staff` o `participante`) -> emisión de `akasha_session` -> limpieza activa (`Max-Age=0`) de `akasha_progress` si pertenecía a otro usuario.
  - **`GET /api/case/state`**: método HTTP (`405`) -> verificación de `akasha_session` (`401`) -> reconstrucción de subfases abiertas (`getUnlockedIds`: solo acepta `akasha_progress` si `progress.usuario === session.usuario`, más subfases iniciales sin `unlockKey` cuyo `releaseAt` ya venció o si `isStaff(session)`) -> proyección filtrada que nunca envía contenido ni `unlockKey` de subfases cerradas -> lectura de `akasha_close_cd` ligada al `usuario` -> inclusión de `staffAheadSubphases` únicamente si `rol === "staff"`.
  - **`POST /api/case/unlock`**: método HTTP (`405`) -> sesión válida (`401`) -> lectura JSON acotada (`400`) -> localización de la siguiente subfase pendiente en orden -> verificación de calendario `releaseAt` (`403` si es futura y `!isStaff(session)`) -> normalización de clave (`normalizeKey`: sin tildes, espacios colapsados, mayúsculas) y comparación constante `safeTextEqual` (`400` si no coincide) -> firma y emisión de nueva cookie `akasha_progress` y devolución del estado actualizado.
  - **`GET /api/case/staff-inspect`**: método HTTP (`405`) -> sesión válida (`401`) -> comprobación estricta `isStaff(session)` (`403` para cualquier `participante`) -> entrega en solo lectura de todas las subfases (incluidas futuras) con `isFutureByCalendar` y `hasUnlockKey`, sin emitir ni alterar ninguna cookie.
  - **`POST /api/case/close`**: método HTTP (`405`) -> sesión válida (`401`) -> verificación de todas las subfases desbloqueadas (`403` si falta alguna) -> verificación de enfriamiento vigente en `akasha_close_cd` (`429`) -> lectura JSON acotada y validación de campos obligatorios (`400`, justificación recortada a 400 caracteres) -> comparación exacta de sospechoso y conjunto deduplicado/ordenado de `nodeIds` contra `server/data/closure.json` -> si falla, firma `akasha_close_cd` y devuelve `400` genérico sin indicar qué campo falló -> si acierta, calcula `verdictDigest` (SHA-256) y `code` (`AK-XXXX-XXXX-XXXX` por HMAC-SHA256 truncado), limpia `akasha_close_cd` y devuelve el ticket.

### 5. Estructura del guardado automático según las sesiones activas

El sistema separa el estado persistente en dos capas que nunca mezclan autoridad con conveniencia local:

1. **Capa autoritativa en servidor (cookies `HttpOnly` firmadas, aisladas por `usuario`)**:
   - `akasha_session` mantiene la sesión activa durante 8 h; se limpia explícitamente con `POST /api/auth/logout`.
   - `akasha_progress` guarda las subfases desbloqueadas durante 30 días, etiquetadas con `usuario`. Si otra cuenta inicia sesión en el mismo navegador, `api/auth/login.js` expira la cookie del usuario previo y `server/case-state.js` ignora cualquier cookie cuyo `usuario` no coincida con la sesión activa.
   - `akasha_close_cd` guarda el enfriamiento tras un cierre fallido ligado al `usuario` y **no** se borra en `logout`, evitando que cerrar y volver a abrir sesión reinicie el temporizador.
2. **Capa de espacio de trabajo local (`localStorage` en `src/modules/progreso/storage.js`)**:
   - Cada sesión activa escribe bajo su propia clave aislada: `akasha:v1:<usuario>`.
   - Estructura persistida (siempre depurada por `sanitizeState` al cargar y al guardar):
     - `schemaVersion`: `1`.
     - `activeTab`: última pestaña seleccionada (validada contra las 5 pestañas fijas).
     - `graph.positions`: mapa `{ [nodeId]: { x, y } }` con coordenadas enteras de cada nodo.
     - `graph.edges`: lista acotada a 200 enlaces `{ id, from, to, label }` (etiqueta limitada a 40 caracteres), compartida entre escritorio y móvil.
     - `ticket`: último objeto de ticket emitido para esa cuenta (para reabrirlo desde la barra superior sin reenviar el cierre).
   - **Disparadores de guardado automático**:
     - Al cambiar de pestaña en `src/views/cuaderno/cuaderno.js`.
     - Al soltar un nodo arrastrado (`pointerup`/`pointercancel`), crear un enlace o eliminar un enlace en `src/modules/nubes/view.js`.
     - Al emitirse un ticket válido en `src/modules/ticket/view.js` (`onTicketIssued`).
     - Errores de cuota de `localStorage` se capturan silenciosamente para no interrumpir la sesión.
3. **Cambio de cuenta en el mismo navegador y respaldo portátil**:
   - Al alternar sesiones (por ejemplo, de `StaffElaris2032` a `PruebaPiloto2032`), cada cuenta lee y escribe únicamente su espacio `akasha:v1:<usuario>` en `localStorage`, manteniendo intacto el tablero de la otra cuenta en el mismo navegador, mientras las subfases desbloqueadas en cookies se reinician para el nuevo usuario si no coinciden.
   - El diálogo `Respaldo local` exporta `{ schemaVersion: 1, usuario, exportedAt, data }` en JSON compacto. Al importar (`parseImportedBackup`), valida `schemaVersion === 1`, exige que `parsed.usuario` coincida con la sesión activa y sanitiza todo el bloque antes de sobrescribir `localStorage`; este respaldo nunca altera `akasha_progress` ni omite las validaciones de servidor.

---

## Registro literal de respuestas

### 2026-12-07 21:47 (-08:00)

Listo. Se aplicaron los tres cambios solicitados, todas las pruebas pasan (`npm run check`) y no se ejecutó `git commit` ni `git push`.

### 1. Padrón reiniciado en `server/data/accounts.json`

- Se eliminaron todas las cuentas anteriores en [server/data/accounts.json](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/server/data/accounts.json) y quedaron únicamente las 2 cuentas solicitadas con sal aleatoria única de 16 bytes y hash `crypto.scrypt` de 64 bytes en hex:
  - `StaffElaris2032` (`nombreVisible`: `Staff`, `rol`: `staff`, `faccion`: `Taller` como fallback neutro que conserva el acento carmesí base del cuaderno, `avatar`: `null`).
  - `PruebaPiloto2032` (`nombreVisible`: `Piloto`, `rol`: `participante`, `faccion`: `Fireflies`, `avatar`: `null`).
- Se actualizó [server/verify.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/server/verify.js) para validar únicamente esas 2 cuentas, sus roles y sus hashes de 64 bytes con sal única.
- Verificación en local contra `api/auth/login.js`: ambos accesos respondieron `200` con su rol correspondiente y un intento con clave incorrecta respondió `401`. No quedó ninguna contraseña en claro ni código numérico en archivos del repositorio.

### 2. Mapa de `graphify` actualizado

Se ejecutó `graphify` usando únicamente el paquete local ya instalado (sin descargar ni ejecutar scripts remotos) y queda fijado como paso posterior a cada cambio estructural.

- Aviso del corpus: `Corpus is ~10,748 words - fits in a single context window. You may not need a graph.`
- Resumen: 173 nodos · 447 aristas · 16 comunidades · Costo de tokens: `0 input · 0 output` (AST local + contexto de documentos/assets ya leídos en sesión).
- Salidas generadas en `graphify-out/`:
  - [graph.html](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/graphify-out/graph.html) — grafo interactivo para abrir en navegador
  - [GRAPH_REPORT.md](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/graphify-out/GRAPH_REPORT.md) — reporte de auditoría
  - [graph.json](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/graphify-out/graph.json) — datos del grafo
- Nota de Git: `graphify-out/` se escribió en el árbol de trabajo; mientras no esté en `.gitignore`, aparecerá en `git status` (puedes ignorarlo o conservar solo las salidas que quieras compartir).

#### God Nodes
1. `renderDecoder()` — 18 aristas
2. `renderNubes()` — 17 aristas
3. `handler()` (`api/case/close.js`) — 16 aristas
4. `sendJson()` — 15 aristas
5. `renderCuaderno()` — 15 aristas
6. `handler()` (`api/auth/login.js`) — 14 aristas
7. `getSession()` — 14 aristas
8. `runConversion()` — 13 aristas
9. `handler()` (`api/case/unlock.js`) — 12 aristas
10. `readServerData()` — 12 aristas

#### Surprising Connections
- `Boletin 118 Original PNG with EXIF` `--conceptually_related_to-->` `decodeMorse()` `[INFERRED]` (`public/assets/evidencias/0.png` -> `src/modules/decodificador/codec.js`)
- `handler()` `--calls-->` `appendSetCookie()`, `parseCookies()`, `readJsonBody()`, `readServerData()` `[EXTRACTED]` (`api/auth/login.js` -> `server/lib.js`)

#### Suggested Questions
- ¿Por qué `renderDecoder()` conecta `Verification & Decoder Core` con `Notebook Shell & Local Progress`? (centralidad de intermediación `0.246`)
- ¿Qué conecta `Terminal Akasha HTML Shell`, `PENDING Operational Checklist` y `Akasha Repository Root` con el resto del sistema? (4 nodos débilmente conectados)
- ¿Conviene dividir `Verification & Decoder Core` (cohesión `0.12612612612612611`) en módulos más enfocados?
- ¿Por qué `renderNubes()` conecta `Decision Cloud Graph` con `Notebook Shell & Local Progress`? (intermediación `0.123`)
- ¿Por qué `renderCuaderno()` actúa como puente entre `Verification & Decoder Core`, `Decision Cloud Graph` y `Client Bootstrap & Login View`? (intermediación `0.106`)

La pregunta más interesante que este grafo puede responder ahora mismo: **¿Por qué `renderCuaderno()` actúa como puente entre `Verification & Decoder Core`, `Decision Cloud Graph` y `Client Bootstrap & Login View`?** Si quieres, puedo trazar ese recorrido con `graphify query`.

### 3. Seguimiento unificado en `PENDING.md`

- Se eliminó `preguntas.md`.
- Se actualizó [PENDING.md](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/PENDING.md) con los pendientes vigentes y se añadió al final el registro literal de esta respuesta bajo encabezado con fecha y hora (sin contraseñas ni códigos numéricos), regla que se mantendrá en todas las respuestas siguientes.

---
*Omitido:* No se agregó `graphify-out/` a `.gitignore` automáticamente ni se extrajeron nodos semánticos con LLM externo sobre las 8 imágenes secundarias de marcos/polaroids sin texto. *Riesgo:* En el diagnóstico de integridad de `graphify` se reportaron 2 self-loops y 14 colapsos de aristas no dirigidas (`contains` + `calls` entre funciones anidadas en cliente), normales en extracción AST de funciones internas en JS.

---

### 2026-12-07 21:57 (-08:00)

Diagnóstico completado y corregido. Todas las comprobaciones automáticas (`npm run check`) y la prueba HTTP real sobre el servidor local pasaron con `StaffElaris2032` y `PruebaPiloto2032` (`login: 200`, `session: 200`, `state: 200`).

### Fallos detectados (en orden de revisión)

1. **Arranque de `npm run dev` en Windows (`server/dev.js`)**:
   - La comprobación `path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)` era sensible a mayúsculas/minúsculas de la letra de unidad en Windows (`c:\` frente a `C:\`), lo que puede hacer que `node server/dev.js` salga sin iniciar el servidor según la terminal.
   - `server.listen(port, '127.0.0.1')` solo escuchaba en IPv4; al abrir `http://localhost:3000` en Windows, el navegador resuelve primero `::1` (IPv6).
2. **Flag `Secure` en cookies sobre HTTP local (`server/lib.js` y `api/**`)**:
   - `isProd()` consideraba producción cualquier ejecución con `VERCEL=1` (incluido `vercel dev` en local), y `serializeCookie` no miraba la petición HTTP (`req`), por lo que podía emitir `Secure` sobre `http://localhost` o `http://127.0.0.1` haciendo que el navegador descartara `akasha_session`.
3. **Secreto de sesión en local (`server/lib.js`)**:
   - Existía una cadena fija de desarrollo (`DEV_FALLBACK_SECRET`) y, si se ejecutaba con `VERCEL=1` en local sin `AKASHA_SESSION_SECRET`, devolvía `500`. Ahora se genera un secreto efímero aleatorio de 32 bytes por proceso únicamente fuera de producción, manteniendo el fallo explícito (`500`) en producción cuando falta la variable de entorno.
4. **Rebote silencioso en cliente (`src/main.js` y `src/views/acceso/acceso.js`)**:
   - Si `/api/auth/login` respondía `200` pero `/api/case/state` fallaba justo después (por cookie descartada o respuesta no JSON si se abrió sin `npm run dev`), `openNotebook()` volvía a llamar `mountLogin()` sin mostrar ningún error, dejando la pantalla de acceso en blanco. También se agregó `cache: 'no-store'` en `apiJson`.

### Archivos modificados

- [server/lib.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/server/lib.js): `isProd()` respeta `VERCEL_ENV !== 'development'`; `getSecret()` usa secreto efímero aleatorio solo en local y falla explícitamente en producción sin `AKASHA_SESSION_SECRET`; nueva función `isHttpsRequest(req)` para activar `Secure` únicamente en HTTPS/producción y omitirlo siempre en HTTP local (`localhost`, `127.0.0.1`, `[::1]`).
- [api/auth/login.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/api/auth/login.js), [api/auth/logout.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/api/auth/logout.js), [api/case/unlock.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/api/case/unlock.js) y [api/case/close.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/api/case/close.js): pasan `req` a `serializeCookie(...)`.
- [server/dev.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/server/dev.js): escucha en dual-stack (`localhost` IPv6/IPv4 y `127.0.0.1`), comparación de ruta insensible a mayúsculas en Windows y `resolveSafe` con `path.relative`.
- [src/main.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/src/main.js) y [src/views/acceso/acceso.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/src/views/acceso/acceso.js): propagación explícita del error si `/api/case/state` falla tras iniciar sesión, detección de respuestas no JSON y `cache: 'no-store'` en peticiones a `/api/`.
- [server/verify.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/server/verify.js): pruebas añadidas para cookie sin `Secure` en HTTP local, con `Secure` en HTTPS, secreto efímero local y fallo explícito en producción.
- [PENDING.md](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/PENDING.md): agregado el registro literal de esta respuesta.

### URL exacta para abrir en el navegador

1. Ejecuta en la raíz del proyecto:
   ```powershell
   npm run dev
   ```
2. Abre en el navegador:
   - `http://localhost:3000` (también responde `http://127.0.0.1:3000`)

---
*Omitido:* No se regeneró `graphify-out/` en este ajuste puntual ni se ejecutó `git commit`/`git push`. *Riesgo:* Si corres `vercel dev` en lugar de `npm run dev` sin `AKASHA_SESSION_SECRET` en `.env.local` y Vercel aísla cada función en un proceso distinto, cada proceso generaría un secreto efímero diferente; para `vercel dev` conviene definir `AKASHA_SESSION_SECRET` en `.env.local`.

---

### 2026-12-08 16:08 (-08:00)

Se completó la auditoría integral del sistema y quedó documentada en [PENDING.md](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/PENDING.md) (respetando la lista de pendientes previos y el registro literal acumulado, sin contraseñas en claro ni códigos numéricos).

### Qué se incorporó en `PENDING.md`

- **Especificaciones generales y arquitectura**: separación estática/serverless (`dist/` frente a `server/data/`), diseño responsivo de cuaderno/libreta, preservación del bloque `eXIf` en `0.png` y cero dependencias externas.
- **Objetivos complejos cubiertos**: aislamiento anti-spoilers sin base de datos, progresión por calendario con vista `staff` sin fugas de privilegios, decodificador desacoplado de 5 métodos, grafo de nubes dual (escritorio/móvil) y emisión de ticket firmado con HMAC truncado.
- **Flujo cronológico desde la primera visita**: pasos detallados desde `GET /` y `GET /api/auth/session` hasta `login`, hidratación del cuaderno (`state` + `localStorage`), desbloqueo secuencial (`unlock`), cierre (`close`) y `logout`.
- **Elementos ocultos del backend y validaciones simultáneas**: gestión de `AKASHA_SESSION_SECRET` (efímero en local, fallo cerrado en producción), detección de `Secure` por petición (`isHttpsRequest`), anatomía de las 3 cookies `HttpOnly` firmadas (`akasha_session`, `akasha_progress`, `akasha_close_cd`) y cadena de validaciones concurrentes por endpoint.
- **Guardado automático y aislamiento por sesión activa**: división entre estado autoritativo en cookies firmadas y espacio de trabajo en `localStorage` (`akasha:v1:<usuario>`), disparadores de persistencia, comportamiento al cambiar de cuenta en el mismo navegador y reglas de respaldo JSON v1.

---
*Omitido:* No se modificó código de la aplicación, no se regeneró `graphify-out/` (no hubo cambios estructurales en código) ni se ejecutó `git commit`/`git push`. *Riesgo:* Si se modifican endpoints, cookies o el esquema `akasha:v1:<usuario>` en futuras iteraciones, la sección de auditoría en `PENDING.md` deberá actualizarse junto con el cambio para no quedar desfasada.

---

### 2026-12-08 21:28 (-08:00)

Listo. Se integró el emblema principal con fondo transparente, se migró la acentuación base a verde esmeralda y se configuraron las tipografías locales normalizadas. Tanto `npm run check` como `node server/build-static.js` pasaron sin errores y no se ejecutó `git commit` ni `git push`.

### Archivos creados y modificados

- **Emblema y favicon (generados desde `assets-originales/Random Stuff.png`, conservando el original intacto)**:
  - [public/assets/texturas/emblema-akasha.webp](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/public/assets/texturas/emblema-akasha.webp) (`512×512`, `26.4 KB`, RGBA transparente sin halo oscuro).
  - [public/favicon.png](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/public/favicon.png) (`128×128`, `9.3 KB`, vinculado en `public/index.html`).
  - `public/assets/evidencias/0.png` y el resto de los assets existentes no fueron modificados (bloque `eXIf` verificado intacto).
- **Vistas y HTML**:
  - [public/index.html](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/public/index.html): enlace al favicon y `<link rel="preload" as="font">` apuntando a las 4 tipografías locales activas (eliminadas las referencias externas sin uso).
  - [src/views/acceso/acceso.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/src/views/acceso/acceso.js): emblema principal en medallón sobre el formulario de inicio de sesión.
  - [src/views/cuaderno/cuaderno.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/src/views/cuaderno/cuaderno.js): emblema discreto junto al título `Terminal Akasha` en la cabecera del cuaderno.
  - [src/modules/ticket/view.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/src/modules/ticket/view.js): emblema discreto en la cabecera de la tarjeta visual del ticket sin modificar `formatTicketForDiscord`.
- **Estilos, servidor y pruebas**:
  - [src/styles/base.css](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/src/styles/base.css): declaraciones `@font-face` locales (`font-display: swap`), migración del acento principal a verde esmeralda y calibración tipográfica.
  - [server/dev.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/server/dev.js): tipos MIME añadidos para `.otf`, `.ttf`, `.woff` y `.woff2`.
  - [server/verify.js](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/server/verify.js): comprobación añadida de existencia de `emblema-akasha.webp`, `favicon.png` y las 4 fuentes locales normalizadas.
  - [PENDING.md](file:///C:/Users/andys/OneDrive/Escritorio/Elaris%20Christmas/PENDING.md): auditoría actualizada con emblema, tokens esmeralda y tipografías locales, más este registro literal al final.

### Nombres finales de las fuentes en `public/fonts/`

Los `.zip` originales permanecen en `assets-originales/`. En `public/fonts/` quedaron normalizadas en minúsculas ASCII con guiones:

- `denora.otf` -> títulos principales (`h1`, acceso y cabecera del cuaderno).
- `relationship-of-melodrame.ttf` -> texto normal / cuerpo (`body`, párrafos, boletín, evidencias y fichas).
- `worldstar.ttf` -> subtítulos (`h2`, `h3`, `h4`), pestañas fijas, etiquetas, badges y botones.
- `terminal-16-unicode.ttf` -> códigos, hashes, decodificador y código del ticket (limitada con `unicode-range: U+0020-00FF` para que Braille Unicode `U+2800–U+28FF` caiga limpiamente a `Segoe UI Symbol`/monoespaciada del sistema sin cuadros vacíos).
- `merguda-serif.otf` -> normalizada en carpeta (conservada sin cargar en CSS).

### Contraste y calibración de lectura

- **Acentuación verde esmeralda**:
  - Acento base y tapa del cuaderno: `#0E6E5F` (contraste `4.97:1` sobre pergamino `#F2ECE1`; texto claro `#FDFBF7` sobre botón `#0E6E5F` con `5.68:1`, ambos WCAG AA).
  - Variante oscura / hover / enlaces / bordes activos: `#0A5247` (`7.30:1` sobre `#F2ECE1` y `8.34:1` en texto blanco sobre botón en hover, WCAG AAA).
  - Tintes suaves y contraste sobre mesa oscura `#1A2329`: `--accent-soft` (`rgba(14, 110, 95, 0.14)`), `--accent-on-dark` (`#34A895` para foco y punto de estado sobre `#1A2329`, con botones fantasma en texto `#F2ECE1`).
  - Se conservaron `Fireflies` (`#B87A1E`), `Lumoni` (`#2E6F64`) y `Lostwings` (`#3F6280`); el fallback neutro (`Taller` u otras cuentas) hereda directamente `#0E6E5F` / `#0A5247`.
- **Tamaño de lectura**:
  - Al medir métricas de `relationship-of-melodrame.ttf` se comprobó un avance ~30 % más compacto que una fuente estándar a `16px`; por eso el cuerpo quedó calibrado en `1.15rem` (~`18.4px`), `line-height: 1.6` y `letter-spacing: 0.015em` en escritorio, y `1.08rem` (~`17.3px`) con `line-height: 1.58` en móvil (`< 900px`), manteniendo `.mono` en `0.92rem` con `tabular-nums`.

---
*Omitido:* No se realizó inspección visual en navegador real (el entorno sandbox bloquea conexiones loopback a `npm run dev`) ni se regeneró `graphify-out/` (solo cambiaron assets, estilos y plantillas sin nuevos módulos ni endpoints). *Riesgo:* En el repo el emblema original se encontraba como `assets-originales/Random Stuff.png` (PNG RGBA, no `.jpg`); se tomó ese archivo intacto como fuente. Además, `dist/` fue generado localmente para verificar `server/build-static.js` y permanece ignorado por `.gitignore`.
