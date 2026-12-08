# Pendientes de contenido real — Terminal Akasha

Este archivo agrupa los datos provisionales que deben reemplazarse antes de abrir el taller al público.

## 1. Padrón cerrado de cuentas (`server/data/accounts.json`)
- Reemplazar las 3 cuentas de prueba (`FirefliesGaming2032`, `LumoniTaller2032`, `LostwingsNorte2032`) por el padrón real.
- Generar cada hash con `node server/hash-account.js <Usuario> <digitos>` (usa `crypto.scrypt` nativo con sal única).
- Configurar `AKASHA_SESSION_SECRET` en las variables de entorno de Vercel (cadena aleatoria larga de al menos 32 bytes).

## 2. Subfases y calendario (`server/data/subphases.json`)
- Sustituir los textos, claves de desbloqueo (`unlockKey`) y fechas opcionales (`releaseAt` en ISO-8601 UTC) de las subfases provisionales (`subfase-1`, `subfase-2`, `subfase-3`).
- Asociar las pruebas gráficas definitivas en `public/assets/evidencias/` y retratos en `public/assets/retratos/`.

## 3. Regla obligatoria de cierre (`server/data/closure.json`)
- Reemplazar `requiredSuspectId` y `requiredNodeIds` por la combinación definitiva de sospechoso + evidencias/objetos requeridos para emitir el ticket.
- Ajustar `cooldownSeconds` si prefieres otro valor dentro del rango de 30–60 s (actualmente `45`).
