# Rezos

App personal (PWA) con las horas de los 5 rezos, brújula hacia la qibla y avisos con el móvil bloqueado.
Sin anuncios, sin servidor y con tus datos solo en tu móvil.

## Cómo funciona

- **Horas y brújula:** se calculan en el propio móvil (librería `adhan`), sin internet. Por defecto Huelva, método Liga Mundial Musulmana.
- **Avisos:** la app genera un archivo `.ics` con los 5 rezos de 12 meses, cada uno con su alerta. Lo importas al Calendario del iPhone y es el Calendario quien te notifica, aunque el móvil esté bloqueado y la app cerrada.
- **Renovación anual:** el `.ics` incluye un evento «Renueva tus rezos» 14 días antes de acabarse, con su aviso. Además la app muestra un banner cuando quedan menos de 21 días.
- **Cambio de hora:** los avisos se guardan en hora universal (UTC), así que el cambio horario de marzo y octubre se aplica solo.

## Publicarla (una vez)

1. Crea un repositorio en GitHub (puede ser público: no hay nada personal dentro) y sube este proyecto a la rama `main`.
2. En el repositorio: **Settings › Pages › Build and deployment › Source: GitHub Actions**.
3. Al hacer push se ejecuta el workflow y te da la URL (`https://TU-USUARIO.github.io/NOMBRE-REPO/`).

## Instalarla en el iPhone

1. Abre la URL en **Safari** › botón Compartir › **Añadir a pantalla de inicio**.
2. Abre la app desde el icono (no desde Safari).
3. En **Qibla** pulsa «Activar brújula» y acepta el permiso de movimiento. Si lo denegaste: Ajustes › Safari › Movimiento y orientación.

## Activar los avisos (una vez al año)

1. App **Calendario** › Calendarios › Añadir calendario › llámalo **Rezos**.
2. En la app, tarjeta «Avisos con el móvil bloqueado»: **Probar aviso (2 min)**. Abre el archivo, elige el calendario «Rezos» y toca Añadir. A los 2 minutos debe llegarte una notificación. **Si no llega, no sigas**: revisa Ajustes › Notificaciones › Calendario y que no esté el modo Concentración.
3. Pulsa **Añadir avisos de 12 meses**, abre el archivo y añádelo al calendario «Rezos». Vuelve a la app y pulsa **Sí, ya están añadidos** (hasta entonces el banner sigue avisándote).
4. Cuando llegue el aviso «Renueva tus rezos» (o salga el banner), repite el paso 3. Si cambias de ciudad o método, también.

> Los eventos llevan un identificador fijo, así que reimportar debería actualizarlos en lugar de duplicarlos. Si ves duplicados, borra el calendario «Rezos», créalo de nuevo y reimporta.

## Desarrollo

```bash
npm install
npm test          # pruebas unitarias (en UTC y en Europe/Madrid)
npm run build     # genera dist/
npm run e2e       # pruebas con navegador (Playwright) y capturas
npm run icons     # regenera los iconos
```
