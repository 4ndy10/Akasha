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
