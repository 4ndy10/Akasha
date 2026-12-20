Implementa o actualiza el archivo privado del segundo chat oculto (`/archivo-11`) con la conversación definitiva entre **Wriothesley** y **Blade**, manteniendo intacta la lógica de seguridad y protección contra spoilers en `dist/`.

### Si todavía no existe la estructura base de `/archivo-11`, créala primero con estas reglas:

1. **Ocultar a Blade en `/registro-akasha` (`api/logs/akasha-chat.js` y `public/registro-akasha/index.html`):**
   - Excluye a `Blade` de `group.members` (quedan **10 integrantes visibles**), conservando `displayCount: 11`.
   - Convierte el contador **`11 integrantes`** (en cabecera y modal) en un enlace discreto hacia **`/archivo-11`** (`cursor: default`, sin subrayado ni tooltip).
2. **Pista oculta en `Boletín` (`server/data/archivo_11_meta.json`, `api/logs/boletin-code.js` y `src/views/cuaderno/cuaderno.js`):**
   - Guarda `cipherBinary`: `"01001011 01100101 01110010 01010110 01001100 01011001 01001111 01100001 01001010 01110001 00111101 00111101"`, `modalMessage`: `"Código de acceso. ¿Tal vez te sea útil para la conversación?"` y `expectedKey`: `"BLADE ?"` (excluido de `dist/`, nunca enviado al cliente).
   - `GET /api/logs/boletin-code` exige `akasha_session` (`401` sin sesión, `403` previo a apertura para participantes) y devuelve solo `{ message, code }`.
   - Al dar **5 clics consecutivos** en la pestaña **`Boletín`** (reiniciando si cambia de pestaña o pasan más de 3 segundos), consulta `GET /api/logs/boletin-code` y muestra el modal con el binario en `Roboto Mono` (`user-select: all`) y botón `Copiar código`.
3. **Endpoint y subpágina protegidos (`api/logs/archivo-11.js`, `public/archivo-11/index.html`, `vercel.json` y `server/dev.js`):**
   - `GET /api/logs/archivo-11` exige `akasha_session`; si no existe la cookie firmada `HttpOnly` `akasha_archivo11`, devuelve `{ locked: true }` sin filtrar Blade ni mensajes.
   - `POST /api/logs/archivo-11` valida `{ key }` en servidor con comparación segura (insensible a mayúsculas/minúsculas; acepta `"BLADE ?"` y `"BLADE?"`), emite `akasha_archivo11` (`Path=/`, `SameSite=Lax`, `Max-Age=1209600`) y devuelve `{ ok: true, locked: false, chat }`; si falla, responde `403` con `"Código incorrecto."`.
   - `public/archivo-11/index.html` usa modo oscuro estilo WhatsApp con **`Montserrat`** (texto y mensajes) y **`Roboto Mono`** (horas, fecha, campo de clave y pie de sistema), con 3 estados: `401` (bloqueado sin sesión), `locked: true` (pantalla de clave sin mencionar a Blade) y `locked: false` (chat 1 a 1 con Blade a la izquierda `#c44d58` y Wriothesley a la derecha `#7fb3c8` con doble palomita discreta y avatares `.webp` obtenidos de `accounts.json` sin exponer credenciales `*Elaris2032`).
   - Añade los `rewrites` de `/archivo-11` y `/archivo-11/` en `vercel.json` y `server/dev.js` sin tocar `/api/*`, `/assets/*` ni `/registro-akasha`.

_(Si toda esta estructura ya existe en el repositorio, consérvala intacta y aplica únicamente los cambios de los puntos siguientes)._

### 1. Contenido definitivo en `server/data/archivo_11_chat.json`

- Asegúrate de que `server/data/archivo_11_chat.json` permanezca fuera de `dist/`.
- **Encabezado:** contacto `Blade` (avatar `.webp` resuelto dinámicamente desde `server/data/accounts.json` por `nombre === 'Blade'`, igual que Wriothesley, sin exponer `usuario`).
- **Colores insignia:** `Wriothesley` `#7fb3c8` · `Blade` `#c44d58`.
- **Fecha visible:** `14 de diciembre de 2032`.
- **Pie de sistema:** `Archivo cifrado · Última sincronización: 14/12/2032 02:04`.
- **Elimina cualquier marcador `[PENDIENTE]`** y carga exactamente estos **20 mensajes** (respetando al pie de la letra minúsculas, puntuación, saltos y horas; usa `parts` estructurado sin `innerHTML`):

1. `01:40` — **Wriothesley**: `te saqué de la lista visible del grupo antes de que el doctor empezara con otro sermón de tres párrafos`
2. `01:40` — **Wriothesley**: `igual sigues contando arriba, así que si querías hacerte el fantasma hoy no te salió del todo bien`
3. `01:44` — **Blade**: `No tengo interés en explicarle nada a personas que no saben cerrar la boca.`
4. `01:44` — **Blade**: `Ya hay suficiente ruido en esa fábrica.`
5. `01:45` — **Wriothesley**: `jajaja sí, cómo no. nuestro pequeño grinch oficial no soporta el espíritu navideño`
6. `01:45` — **Wriothesley**: `pero no te traje al taller para que estés cantando villancicos. te traje porque parece que eres el único que sabe hacer su trabajo como se debe`
7. `01:47` — **Blade**: `Esos juguetes son basura. Nadie aquí respeta la precisión y la atención al detalle.`
8. `01:48` — **Wriothesley**: `y justo por eso te estoy escribiendo ahorita, antes de que me toque cerrar toda la maldita fábrica`
9. `01:48` — **Wriothesley**: `faltan tornillos, engranajes y acero. piezas que no se pierden solas.`
10. `01:49` — **Wriothesley**: `dime la verdad antes de que eche a todo el mundo encima: te fuiste a encerrar con tu aceite y metal porque te dio nostalgia de tu viejo taller?`
11. `01:53` — **Blade**: `En mi taller todo tenía un lugar exacto. Herramientas, prototipos, acero. Nadie entraba. Nadie preguntaba.`
12. `01:53` — **Blade**: `Cuando la radio empezó con lo de las ventiscas, los pedidos se me acumulaban y nadie venía a recogerlos. Me quedé con las manos llenas, rodeado de metal que ya nadie iba a usar.`
13. `01:55` — **Wriothesley**: `...ok, eso sonó mucho más sombrío de lo que esperaba para estas horas de la madrugada.`
14. `01:59` — **Wriothesley**: `contéstame sin rodeos: fuiste tú o no? y si no fuiste tú, qué estabas haciendo fuera de tu estación?`
15. `02:00` — **Blade**: `No me interesan tus juguetes.`
16. `02:00` — **Blade**: `Tampoco me interesa encontrar quién está jodiendo el inventario. Me importa la persona a quien le pertenezco. Y eso es suficiente.`
17. `02:02` — **Wriothesley**: `...`
18. `02:02` — **Wriothesley**: `qué puto miedo das a estas horas, blade.`
19. `02:03` — **Wriothesley**: `mira, te voy a dejar fuera de la lista un rato más. pero más te vale mantener las manos lejos de mis tornillos, o el próximo que subo al pizarrón de sospechosos eres tú`
20. `02:04` — **Blade**: `No me importa el pizarrón.`

### 2. Interfaz de `public/archivo-11/index.html`

- Retira cualquier nota o banner provisional que indique que el diálogo está pendiente de edición.
- Renderiza al pie del chat la píldora/nota discreta en `Roboto Mono`: **`Archivo cifrado · Última sincronización: 14/12/2032 02:04`**.
- Renderiza todos los textos mediante DOM seguro (`textContent`, sin `innerHTML`).

### 3. Verificación y registro

- Actualiza `server/verify.js` para validar:
  1. `GET /api/logs/akasha-chat` devuelve **10 integrantes** (sin Blade) con `displayCount: 11`.
  2. `GET /api/logs/boletin-code` responde `401` sin sesión y devuelve el binario y mensaje esperado con sesión (sin incluir `BLADE ?`).
  3. `GET /api/logs/archivo-11` responde `401` sin sesión, `{ locked: true }` con sesión sin desbloquear (sin filtrar Blade ni mensajes), rechaza claves incorrectas con `403`, y con `"BLADE ?"` devuelve `{ locked: false, chat }` con la cookie `akasha_archivo11`, exactamente **20 mensajes** (sin ningún `[PENDIENTE]`), fecha `14 de diciembre de 2032`, la nota final `Archivo cifrado · Última sincronización: 14/12/2032 02:04`, avatares `.webp` válidos y cero fuga de usuarios `*Elaris2032`.
  4. Ni `archivo_11_meta.json`, ni `archivo_11_chat.json`, ni `BLADE ?`, ni el binario literal, ni frases del diálogo se empaquetan en `dist/`.
  5. Las rutas `/archivo-11` y `/api/logs/archivo-11` responden correctamente en `server/dev.js` y `vercel.json`.
- Ejecuta `npm run check` y `npm run build` para confirmar que todo pasa sin errores.
- Registra el resumen al final de `PENDING.md` con fecha y hora, sin hacer `git commit` ni `git push`.
