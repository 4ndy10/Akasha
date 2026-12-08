# Registro de preguntas y decisiones — Terminal Akasha

Todas las decisiones cerradas del proyecto en orden numérico.

---

### Q1 — Modelo del padrón de cuentas y validación
- **Decisión final:** Padrón cerrado en JSON privado en servidor (`server/data/accounts.json`) con contraseñas hasheadas, validado en función serverless de Vercel sin exponer padrón ni hashes al cliente.
- **Detalles fijados:**
  - Usuario: `[FacciónCamelCase][PersonajeCamelCase]2032` (ej. `FirefliesGaming2032`).
  - Contraseña: `[FacciónCamelCase][PersonajeCamelCase]2032_[000]` (`000` = número privado de 3 dígitos).
  - Facciones base: `Fireflies`, `Lumoni`, `Lostwings`.
  - Progreso por usuario guardado en `localStorage`.
  - Interfaz en español con *sentence case* y sin nombres de evento ni títulos de misterio en rutas, archivos, claves ni textos del cliente.

---

### Q2 — Sesión tras validar acceso
- **Decisión final:** Perfil público mínimo (`usuario`, `faccion`, `nombreVisible`, `avatar`) + cookie `HttpOnly`, `Secure` (en HTTPS/producción) y `SameSite=Lax` firmada con secreto en variable de entorno de Vercel, más endpoint de cierre de sesión para probar varias cuentas en el mismo dispositivo.

---

### Q3 — Efecto de la facción en la experiencia
- **Decisión final:** Mismas pistas y subfases para las tres áreas; `Fireflies`, `Lumoni` y `Lostwings` cambian acentos visuales, cabecera del perfil y texto ambiental menor.

---

### Q4 — Estructura de subfases y relación con el cuaderno
- **Decisión final:** Las 5 pestañas son fijas (`Boletín`, `Evidencias`, `Sospechosos`, `Nubes de decisión` y `Decodificador`), con texto completo o `aria-label` + `title` claros. Las subfases agregan entradas dentro de esas pestañas sin alterar la navegación.

---

### Q5 — Condición de desbloqueo entre subfases
- **Decisión final:** Desbloqueo por clave o asociación validada, más una fecha/hora de liberación opcional en servidor para acompañar los días de rol. Si alguien entra tarde y ya se liberaron varias, las recorre en orden sin quedarse fuera.

---

### Q6 — Protección contra spoilers de subfases bloqueadas
- **Decisión final:** Subfases bloqueadas y reglas de cierre viven en `server/data/` y se entregan desde serverless solo al cumplir la condición, verificando también la cookie de sesión.

---

### Q7 — Modo de uso del decodificador
- **Decisión final:** Selector manual por método, conversión en vivo y vista rápida de los 25 desplazamientos en César. Sin autodetección mágica.

---

### Q8 — Convenciones de alfabeto y formatos
- **Decisión final:** César A–Z (26 letras; tildes y `Ñ` pasan intactas), Morse ITU (`/` entre palabras, espacio entre letras; sin tildes), binario ASCII/UTF-8 de 8 bits y Braille Unicode (`U+2800–U+28FF`, equivalencias en español) con rejilla clicable de 6 puntos. Solo decodificación como modo principal, con codificación opcional breve.

---

### Q9 — Vínculo entre decodificador y progreso del caso
- **Decisión final:** Herramienta libre de apoyo, desacoplada del caso y sin listas de claves embebidas.

---

### Q10 — Nodos y enlaces permitidos
- **Decisión final:** Tres tipos de nodo (`pista`, `objeto`, `sospechoso`), enlaces con *hover* sutil y etiqueta breve opcional. El sistema no califica enlaces sueltos mientras el jugador explora.

---

### Q11 — Origen de los nodos y edición libre
- **Decisión final:** Los nodos aparecen al desbloquear evidencias o fichas; posiciones y enlaces se guardan por usuario en `localStorage`. Sin notas libres por ahora.

---

### Q12 — Interacción del grafo en móvil (libreta vertical)
- **Decisión final:** Lienzo con arrastre y zoom en escritorio; en móvil, lista/tarjetas donde se toca origen y destino (sin `→` decorativo en etiquetas). Mismo formato de datos en `localStorage`.

---

### Q13 — Condición para habilitar el ticket
- **Decisión final:** Requiere todas las subfases desbloqueadas y validar una lista obligatoria de asociaciones estructuradas (sospechoso + evidencias/objetos requeridos, cuyos valores exactos quedan en `PENDING.md`), más un campo corto de justificación que no se califica por palabras clave.

---

### Q14 — Evaluación de la conclusión y reintentos
- **Decisión final:** Validación en servidor contra la lista obligatoria, reintentos permitidos con enfriamiento corto (30–60 s) firmado en una cookie `HttpOnly` tras fallo y mensaje genérico sin señalar qué campo falló.

---

### Q15 — Formato y entrega del ticket emitido
- **Decisión final:** Tarjeta en pantalla con usuario, facción, fecha/hora exacta (UTC y hora local), resumen y un código corto firmado en servidor (HMAC truncado) para detectar ediciones a mano al pegarlo en Discord, más botón de copiar texto listo. Sin descarga de imagen ni registro central por ahora.

---

### Q16 — Stack mínimo y lenguaje
- **Decisión final:** HTML/CSS/JS modular nativo en cliente (sin Vite, frameworks ni dependencias nuevas) + funciones serverless de Vercel en Node.js ESM (`.js`).

---

### Q17 — Hash de contraseñas y protección contra fuerza bruta
- **Decisión final:** `crypto.scrypt` nativo con sal única por cuenta en el JSON privado + espera progresiva básica en memoria (asumiendo reinicio entre instancias serverless).

---

### Q18 — Destino y peso de los 5 assets existentes
- **Decisión final:** `0.png` intacto como PNG en `public/assets/evidencias/` (conservando su bloque `eXIf` sin recomprimir). `Frame_Notebook.png`, `Frame_ProfilePicture.png`, `Polaroid_Single.png` y `Polaroid_Multiple.jpg` convertidos a WebP en `public/assets/` usando Pillow ya instalado en el equipo, conservando originales fuera de `public/`.

---

### Q19 — Respaldo de progreso en `localStorage`
- **Decisión final:** Exportar/importar un bloque JSON compacto (copiar/pegar) con versión de esquema. No sustituye la validación de subfases ni del cierre en servidor.
