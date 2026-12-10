# Rezos

App personal (PWA) con las horas de los 5 rezos, brújula hacia la qibla y avisos con el móvil bloqueado.
Sin anuncios, sin servidor y con tus datos solo en tu móvil.

## Cómo funciona

- **Horas y brújula:** se calculan en el propio móvil (librería `adhan`). Por defecto Huelva, método Liga Mundial Musulmana.
- **Avisos:** un Worker de Cloudflare (plan gratuito) guarda la suscripción de tu móvil y, a la hora exacta de cada rezo, te envía una notificación push («Hora de Asr · 15:56 · Huelva»), aunque el móvil esté bloqueado y la app cerrada. Calcula cada día, así que no hay que renovar nada y el cambio de hora se aplica solo.
- **Dónde vive:** app y servidor en https://rezos.zohairmouhim5.workers.dev. Cada push a `main` lo publica Cloudflare automáticamente (Workers Builds, configurado en `wrangler.jsonc`).
- **Privacidad:** el servidor solo guarda la dirección de avisos de tu móvil y tu ubicación/método de cálculo. Máximo 5 dispositivos.

## Instalarla en el iPhone

1. Abre https://rezos.zohairmouhim5.workers.dev en **Safari** › Compartir › **Añadir a pantalla de inicio**.
2. Abre Rezos **desde el icono** (en Safari normal iOS no permite avisos).
3. En la tarjeta **Avisos** pulsa **Activar avisos** y acepta el permiso.
4. Pulsa **Probar aviso (1 min)** y bloquea el móvil: debe llegarte «Aviso de prueba».
5. En **Qibla** pulsa «Activar brújula» y acepta el permiso de movimiento.

Si no llegan avisos: Ajustes › Notificaciones › Rezos (permitir) y revisa el modo Concentración.

## Desarrollo

```bash
npm install
npm test          # pruebas unitarias (en UTC y en Europe/Madrid)
npm run build     # genera dist/
npm run e2e       # pruebas con navegador (Playwright) y capturas
npm run e2e:worker  # Worker real en local + receptor push que descifra los avisos (~1,5 min)
npm run dev       # Worker en local (wrangler dev)
npm run icons     # regenera los iconos
```
