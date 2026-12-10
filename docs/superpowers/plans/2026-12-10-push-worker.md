# Avisos push con Cloudflare Worker — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Sustituir los avisos por calendario por notificaciones Web Push enviadas por un Worker de Cloudflare que también sirve la PWA.

**Architecture:** Un Worker `rezos` (Workers Builds, vinculado al repo) sirve `dist/` como assets y expone `/api/*`. Un Durable Object SQLite `RezosHub` guarda claves VAPID y suscripciones y programa una alarma para el siguiente rezo. Cifrado RFC 8291 (aes128gcm) y VAPID RFC 8292 con WebCrypto.

**Tech Stack:** Cloudflare Workers + Durable Objects (plan gratuito), wrangler 4, adhan (compartido con la app), http_ece (solo tests).

**Spec:** diseño aprobado en conversación el 2026-12-10 (resumen): app y servidor en `rezos.zohairmouhim5.workers.dev`; botones Activar avisos / Probar aviso (1 min) / Desactivar; alarma al rezo exacto; claves generadas por el servidor; máx. 5 dispositivos; se elimina el calendario (.ics, cobertura, banner) y la publicación en GitHub Pages.

## Global Constraints
- Sin secretos en el repo; VAPID generado y guardado en el DO la primera vez.
- Endpoints push permitidos solo en hosts de servicios push (`web.push.apple.com`, `fcm.googleapis.com`, `*.push.services.mozilla.com`, `*.notify.windows.com`); `http://localhost` solo con `ALLOW_LOCAL_PUSH=1` (dev).
- Máx. 5 suscripciones. `sub` VAPID = `https://rezos.zohairmouhim5.workers.dev` (sin email).
- Avisos: título `Hora de {Fajr|Dhuhr|Asr|Maghrib|Isha}`, cuerpo `{HH:MM} · {ciudad}`; sin Salida del sol.
- `/api/*` nunca se cachea en el service worker.

## Review Focus
1. Alarma retrasada o perdida: un rezo con hasta 10 min de retraso se envía igual; nunca dos veces (lastSent).
2. Suscripción caducada (404/410 del servicio push): se borra y no rompe el resto.
3. iPhone sin instalar la app / permiso denegado: mensaje claro con los pasos.
4. Cambio de ajustes con avisos activos: el servidor recibe la nueva ubicación.
5. Cambio horario: el servidor calcula en UTC por día local (reutiliza `computeDay`/`nextPrayer`).

### Task 1: Web Push (cifrado + VAPID)
Files: `worker/webpush.js`, `test/webpush.test.js`.
Produces: `generateVapidKeys() -> {publicKey: b64url(raw 65B), privateJwk}`; `encryptPayload(payload: string, p256dh: b64url, auth: b64url) -> Uint8Array`; `vapidHeaders(endpoint, keys, subject, now) -> {Authorization, ...}`; `buildPushRequest(sub, payload, keys, subject, now) -> {url, init}`.
- [ ] Tests: http_ece descifra lo cifrado con las claves del cliente → texto original; JWT verificable con la clave pública, `aud` = origen del endpoint, `exp` ≤ now+24h; cabeceras `TTL`, `Content-Encoding: aes128gcm`, `Urgency: high`. RED → GREEN.

### Task 2: Planificador puro
Files: `worker/schedule.js`, `test/schedule.test.js`. Consumes `computeDay`, `localYmd`, `nextPrayer`.
Produces: `dueEvents(now, sub) -> [{key, name, time}]` (rezos con time ∈ (now−10 min, now+5 s] no presentes en `sub.lastSent`, más `test` si `sub.testAt ≤ now+5 s`); `nextWakeup(now, subs) -> Date|null`; `isAllowedEndpoint(url, allowLocal) -> boolean`; `messageFor(event, settings) -> {title, body, tag}`.
- [ ] Tests: Review Focus 1 (retraso 9 min se envía, 11 min no, ya enviado no), test pendiente, nextWakeup mínimo entre subs y test, hosts permitidos/denegados. RED → GREEN.

### Task 3: Worker + Durable Object
Files: `worker/index.js`, `wrangler.jsonc`, `.dev.vars` (no commit), `test/e2e/push.e2e.mjs`.
- [ ] `RezosHub`: `/api/vapid` GET, `/api/subscribe` POST {subscription, settings}, `/api/unsubscribe` POST {endpoint}, `/api/test` POST {endpoint}; `alarm()` envía, borra 404/410, guarda lastSent, reprograma. El resto de rutas → `env.ASSETS`.
- [ ] Verificación local con `wrangler dev` + receptor push local que descifra con http_ece: suscribir, pedir prueba, recibir y descifrar el aviso; validar rechazo de endpoint no permitido y límite de 5.

### Task 4: App (cliente push) y limpieza
Files: `src/push.js` (nuevo), `src/app.js`, `public/sw.js`, `public/index.html`, `public/styles.css`; eliminar `src/ics.js`, `src/alerts.js`, `test/ics.test.js`, `test/e2e/alerts.e2e.cjs`, funciones de cobertura de `src/settings.js` y sus tests, `.github/workflows/pages.yml`; actualizar `README.md`.
- [ ] e2e `test/e2e/push-ui.e2e.cjs`: sin soporte push o no instalada → mensaje de instalación; permiso denegado → instrucciones; flujo activar con API simulada → POST a `/api/subscribe` con settings; cambiar ajustes con avisos activos re-envía; SW ignora `/api/`.
- [ ] Todos los tests + e2e verdes; build; push a `main`; comprobar en `workers.dev` que `/app.js` da 200 y `/api/vapid` devuelve clave.
