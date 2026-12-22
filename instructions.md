Implementa un tercer nivel oculto tipo minijuego retro pixel-art (FNAF / Atari, sin audio) en `/bitacora-c`, su pista cifrada de 2 muestras de color en la pestaña `Perfil` del cuaderno y su enlace discreto en el avatar de Wriothesley de las `01:59` dentro de `/archivo-11`. Mantén estrictamente los **6 archivos `.js` en `api/`** (reutilizando `api/logs/[action].js`, sin crear nuevas Serverless Functions) y asegura que ninguna clave, color literal ni contenido del minijuego se filtre en `src/`, `public/` o `dist/`.

### 1. Datos protegidos en servidor (`server/data/bitacora_c_meta.json`)

- Crea `server/data/bitacora_c_meta.json` (asegurando que NO se copie a `dist/`):
  - `expectedKey`: `"CENIZA"` _(nunca se envía al cliente)_
  - `swatchColors`: `["#58564D", "#52415A"]` _(Atbash de `CENIZA` = `XVMRAZ` → Hexadecimal ASCII `58 56 4D 52 41 5A`; nunca se envían como texto al cliente)_
  - `swatchModalMessage`: `"Muestra de registro. ¿Tal vez te sea útil para otro archivo?"`
  - `gameConfig`: textos y tiempos del juego para no dejarlos fijos en `dist/`:
    - `phase1Title`: `"GIVE GIFTS"`
    - `phase2Title`: `"GIVE GIFTS ?"`
    - `giftsPerChildPerCycle`: `3`
    - `reopenDelayMs`: `5000`
    - `fireDurationMs`: `7500`
    - `impactDurationMs`: `220`
    - `snowDurationMs`: `4000`
    - `redirectTo`: `"/archivo-11"`

### 2. Nuevas acciones dentro del router existente (`api/logs/[action].js`)

NO agregues archivos `.js` nuevos en `api/`. Añade dos acciones en `api/logs/[action].js`:

- **`GET /api/logs/perfil-muestra`**
  - Exige cookie `akasha_session` válida (`401` sin sesión, `403` previo a apertura para participantes).
  - Genera en el servidor (usando solo módulos nativos de Node, p. ej. `zlib`, con color truecolor RGB 8-bit `colorType: 2`, sin canal alfa, sin perfil ICC ni chunks de texto/metadatos) **2 imágenes PNG sin pérdida** (`120×120 px` cada una) con color sólido plano exacto para cada entrada de `swatchColors`:
    - Muestra 1: RGB `(88, 86, 77)` (`#58564D`).
    - Muestra 2: RGB `(82, 65, 90)` (`#52415A`).
  - Devuelve JSON `{ message: swatchModalMessage, swatches: ["data:image/png;base64,...", "data:image/png;base64,..."] }` con `Cache-Control: no-store`.
  - **Importante:** la respuesta NO debe contener las cadenas `#58564D`, `#52415A`, `58564D`, `52415A`, `XVMRAZ` ni `CENIZA`.

- **`GET /api/logs/bitacora-c` y `POST /api/logs/bitacora-c`**
  - Exige cookie `akasha_session` (`401` si falta, `403` previo a apertura para participantes).
  - Exige también la cookie firmada `HttpOnly` `akasha_archivo11` (`403` si el usuario aún no ha desbloqueado `/archivo-11`, respetando el orden narrativo).
  - `GET`: si existe una cookie firmada `HttpOnly` válida `akasha_bitacorac` (firmada con `AKASHA_SESSION_SECRET`), devuelve `{ locked: false, config: gameConfig }`. Si no existe, devuelve `{ locked: true }` sin filtrar nada del juego.
  - `POST`: recibe `{ key }`, recorta espacios externos y compara en servidor de forma segura (`crypto.timingSafeEqual`) en mayúsculas contra `expectedKey` (`"CENIZA"`). Si coincide, emite la cookie `HttpOnly` `akasha_bitacorac` (`Path=/`, `SameSite=Lax`, `Max-Age=1209600`, `Secure` cuando corresponda al entorno igual que las demás cookies) y devuelve `{ ok: true, locked: false, config: gameConfig }`. Si no coincide, responde `403` con `"Código incorrecto."` (sin pistas).

### 3. Pista oculta de 1 clic en la pestaña `Perfil` (`src/views/cuaderno/cuaderno.js` y `src/styles/base.css`)

- Localiza **exclusivamente la imagen grande de perfil del usuario** dentro de la pestaña **`Perfil`** (la que acompaña a `Usuario de acceso` y `Área asignada`). NO modifiques el retrato pequeño de la cabecera junto a `Terminal Akasha`.
- Conviértela en un disparador de **1 clic** sin señales de interactividad (`cursor: default`, sin `title`/tooltip, sin cambio en `:hover`/`:active`, sin contorno fuera de `:focus-visible`).
- Al hacer clic, consulta `GET /api/logs/perfil-muestra` y abre un modal limpio con la estética actual del cuaderno (cerrable con `Cerrar`, clic fuera o `Esc`) que muestre:
  - El texto recibido (`Muestra de registro. ¿Tal vez te sea útil para otro archivo?`).
  - Las **2 muestras de color** lado a lado sobre un fondo neutro claro o gris medio limpio, con separación visible entre ellas, renderizadas como `<img>` desde los `data:image/png;base64,...` devueltos por el servidor.
  - **Prohibido mostrar códigos hexadecimales, etiquetas, botón de copiar o textos `alt`/`title`/`aria-label`/`data-*` que revelen los valores de color.** Usa `alt="Muestra 1"` y `alt="Muestra 2"`.
  - Para preservar exactamente los valores RGB al tomar captura de pantalla: `opacity: 1`, `filter: none`, `backdrop-filter: none`, `mix-blend-mode: normal`, `box-shadow: none`, `border-radius: 0`, `border: none` sobre los `<img>`, `image-rendering: pixelated`, sin superposiciones encima ni degradados.
- **No modifiques** la pestaña `Decodificador` (no debe incluir ni Atbash ni Hexadecimal).

### 4. Enlace oculto en `/archivo-11` (`public/archivo-11/index.html` y `api/logs/[action].js`)

- En `/archivo-11`, **únicamente** la foto de perfil de **Wriothesley** en el mensaje de las **`01:59`** (`"contéstame sin rodeos: fuiste tú o no? y si no fuiste tú, qué estabas haciendo fuera de tu estación?"`) debe actuar como enlace hacia `/bitacora-c`.
- Identifica ese mensaje de forma precisa (p. ej. agregando una bandera discreta o validando `sender === 'Wriothesley' && time === '01:59'`, asegurándote de que ningún otro avatar de Wriothesley sea clicable).
- Estilo totalmente discreto: `cursor: default`, sin subrayado, sin `title`/tooltip, sin cambios visuales en `:hover`/`:active`, sin contorno fuera de `:focus-visible`.

### 5. Subpágina del minijuego (`public/bitacora-c/index.html`, `vercel.json` y `server/dev.js`)

- Agrega los `rewrites` de `/bitacora-c` y `/bitacora-c/` hacia `bitacora-c/index.html` en `vercel.json` (respetando `/api/*`, `/assets/*`, `/registro-akasha` y `/archivo-11`) y replica el mismo enrutamiento en `server/dev.js`.
- Implementa **4 estados** en `public/bitacora-c/index.html` usando `Montserrat` y `Roboto Mono`, DOM seguro (`textContent`, sin `innerHTML`) y **CERO audio** (ningún `<audio>`, ni `AudioContext`, ni sonidos sintetizados):
  1. **`401` (sin sesión):** pantalla oscura minimalista con botón para volver a `/`.
  2. **`403` (sin haber desbloqueado `/archivo-11`):** pantalla oscura minimalista con botón para volver a `/archivo-11`, sin pistas ni spoilers.
  3. **`locked: true` (puerta de clave):** diseño oscuro CRT sobrio con campo de texto para introducir la clave, botón `Acceder`, mensaje neutro `"Código incorrecto."` ante error y botón `← Volver` hacia `/archivo-11`. Sin mencionar colores, Atbash, hexadecimal, cabaña, elfo, regalos, escarabajo ni Itto.
  4. **`locked: false` (minijuego HTML5 Canvas):**
     - **Estética FNAF / Atari pura:** fondo exterior `#000000`, canvas interno de baja resolución (p. ej. `256×256`) escalado de forma nítida (`image-rendering: pixelated`), líneas CRT sutiles en CSS (`pointer-events: none`), **sin temporizador** y **sin audio**.
     - **Controles:** `WASD` y flechas en PC (`preventDefault()` en flechas durante la partida). Cruceta táctil discreta (`↑ ↓ ← →`) con soporte `pointerdown`/`pointerup`/`pointercancel`/`pointerleave` para móvil y pantallas táctiles. El elfo debe moverse **lento** (estilo guardia/Puppet del minijuego de FNAF 2; p. ej. `~44–50` px lógicos/s, con animación simple de 2 frames y colisión contra las paredes de la cabaña).
     - **Escenario (cabaña cuadrada):** muros/vigas gruesos de madera oscura (`#2b1b12` / `#3a2417`), 4 esquinas interiores con un **niño** pixel-art en cada una y su **caja de regalo** adyacente. Todas las cajas inician **abiertas**.
     - **Fase 1 (`0` a `11` entregas):**
       - Piso de la cabaña en **café muy oscuro** (p. ej. `#1a0f09` con líneas de tablones ligeramente más oscuras).
       - Encabezado superior: **`GIVE GIFTS`** (valor recibido de `config.phase1Title`) y un contador discreto estilo retro (`00/24`).
       - Al acercarse el elfo lo suficiente a una caja **abierta**, se registra automáticamente 1 entrega (sin botón extra), la caja pasa a **cerrada**, y tras **`~5 segundos`** (`config.reopenDelayMs`) vuelve a **abrirse** si a ese niño aún le quedan entregas en el ciclo actual (máximo **3 entregas por niño** en la Fase 1 = **12 totales**). Si ya recibió las 3 de la Fase 1, su caja permanece cerrada hasta que los otros tres terminen.
     - **Fase 2 (`12` a `23` entregas):**
       - Al completar el regalo **12**, el piso cambia a un **café un poco más claro** (p. ej. `#2e1c12` con tablones visibles), las 4 cajas se **reabren** (3 entregas más por niño = **12 adicionales**) y el encabezado cambia a **`GIVE GIFTS ?`** (`config.phase2Title`).
       - El signo **`?`** inicia casi invisible (`alpha ≈ 0.08` al llegar a 12 entregas) y se aclara de manera progresiva en cada entrega hasta alcanzar opacidad total (`1.0`) en la entrega **24**.
     - **Secuencia final (al completar la entrega #24) — BLOQUEADA E INSALTABLE:**
       - Desde el instante de la entrega #24: **bloquea por completo el movimiento y toda entrada** (teclado, ratón, táctil y `Escape`), oculta/deshabilita la cruceta táctil, y **NO incluyas botón de saltar, cerrar ni volver** durante ninguna escena de la animación.
       - **Escena 1 — Cabaña incendiada (`7.5 s`, `config.fireDurationMs`):** congela/retira al elfo (cero movimiento). Muestra la misma cabaña con los **4 niños tirados en el suelo sobre manchas rojizas** (`#7a1414` / `#991b1b`) y pequeños sprites animados de **fuego pixel-art** (naranja/rojo/amarillo) alrededor del perímetro de la cabaña. **Escarabajo morado oculto (Onikabuto):** colócalo quieto y semiescondido en una esquina oscura pegado junto a una viga (lejos de las llamas más brillantes para que no quede tapado), de tamaño **muy pequeño** (`~8×8` px lógicos en canvas `256×256`, silueta de escarabajo con pequeño cuerno en morado oscuro `#6b2fa0` / `#4a1d75`) y con **baja opacidad (`~0.30`)**, difícil de distinguir a simple vista pero perceptible al examinar la imagen.
       - **Escena 2 — Frame de impacto (`0.22 s`, `config.impactDurationMs`):** estática CRT abrupta con franjas horizontales rojas y negras estilo FNAF 2 (**sin rostro, sin cuernos y sin audio**).
       - **Escena 3 — Niño en la nieve (`4 s`, `config.snowDurationMs`):** corte seco a una escena exterior minimalista con cielo nocturno oscuro arriba, suelo de nieve blanca/gris pixelada (`#d6dbe0` / `#adb5bd`) abajo y **un niño tirado sobre una mancha rojiza** (`#8f1111` / `#b01818`).
       - **Cierre automático:** al finalizar la Escena 3, redirige automáticamente a **`/archivo-11`** (`window.location.replace('/archivo-11')`). La cookie `akasha_bitacorac` permanece activa para que puedan volver a entrar y rejugar cuantas veces quieran sin volver a escribir la clave.

### 6. Verificación y registro

- Actualiza `server/verify.js` para validar:
  1. `api/` mantiene exactamente **6 archivos `.js`** (`<= 12`).
  2. `GET /api/logs/perfil-muestra` responde `401` sin sesión y `200` con sesión, devolviendo 2 PNG válidos sin pérdida cuyos píxeles decodificados coinciden exactamente con RGB `(88, 86, 77)` y `(82, 65, 90)`, sin incluir las cadenas `#58564D`, `#52415A`, `XVMRAZ` ni `CENIZA`.
  3. `GET /api/logs/bitacora-c` responde `401` sin sesión, `403` sin `akasha_archivo11`, `{ locked: true }` con `akasha_archivo11` sin `akasha_bitacorac`; `POST` rechaza claves inválidas con `403` (`"Código incorrecto."`) y acepta `"CENIZA"` emitiendo `akasha_bitacorac` y devolviendo `config`.
  4. `bitacora_c_meta.json`, `CENIZA`, `XVMRAZ`, `#58564D`, `#52415A`, `onikabuto`, `escarabajo` e `itto` NO aparecen en `src/`, `public/` ni `dist/` (y `bitacora-c/index.html` no contiene `AudioContext`, `webkitAudioContext`, `<audio>` ni botón de saltar animación).
  5. El disparador de 1 clic en `cuaderno.js` está solo en el retrato grande de `Perfil`, el enlace hacia `/bitacora-c` en `archivo-11/index.html` está solo en el avatar de Wriothesley de las `01:59`, y las rutas `/bitacora-c` y `/api/logs/*` funcionan en `server/dev.js` y `vercel.json`.
- Ejecuta `npm run check` y `npm run build` y confirma que ambos pasan sin errores.
- Registra el resumen al final de `PENDING.md` con fecha y hora, sin hacer `git commit` ni `git push`.
