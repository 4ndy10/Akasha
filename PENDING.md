# Pendientes de contenido real — Terminal Akasha

Este archivo agrupa los datos provisionales que deben reemplazarse antes de abrir el taller al público.

## 1. Padrón cerrado de cuentas (`server/data/accounts.json`)
- Ya están cargadas las cuentas de prueba `FirefliesGaming2032` (`Gaming`, `/assets/retratos/gaming.webp`) y `LumoniPhainon2032` (`Phainon`, `/assets/retratos/phainon.webp`) con hashes `scrypt` de 64 bytes y sal única.
- Quedan aún las cuentas placeholder `LumoniTaller2032` y `LostwingsNorte2032` (retirarlas o sustituirlas cuando se cargue el padrón completo).
- Agregar las imágenes `/assets/retratos/gaming.webp` y `/assets/retratos/phainon.webp` cuando estén listas (mientras tanto la interfaz cae a iniciales sin icono roto).
- Generar hashes nuevos con `node server/hash-account.js <Usuario> <3digitos>` (usa `crypto.scrypt` nativo de 64 bytes con sal única).
- Configurar `AKASHA_SESSION_SECRET` en las variables de entorno de Vercel (cadena aleatoria de al menos 32 bytes).

## 2. Subfases y calendario (`server/data/subphases.json`)
- Sustituir los textos, claves de desbloqueo (`unlockKey`) y fechas opcionales (`releaseAt` en ISO-8601 UTC) de las subfases provisionales (`subfase-1`, `subfase-2`, `subfase-3`).
- Asociar las pruebas gráficas definitivas en `public/assets/evidencias/` y retratos en `public/assets/retratos/`.

## 3. Regla obligatoria de cierre (`server/data/closure.json`)
- Reemplazar `requiredSuspectId` y `requiredNodeIds` por la combinación definitiva de sospechoso + evidencias/objetos requeridos para emitir el ticket.
- Ajustar `cooldownSeconds` si prefieres otro valor dentro del rango de 30–60 s (actualmente `45`).
