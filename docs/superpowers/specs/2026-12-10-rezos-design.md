# Rezos — diseño (aprobado por el usuario el 2026-12-10)

## Intención
App personal, gratis, sin anuncios y con datos solo en el móvil, para el día a día: ver las horas de los 5 rezos de Huelva, recibir una notificación a cada hora (también con el iPhone bloqueado, no hace falta sonido de adhan) y tener una brújula hacia la qibla. Debe estar siempre al día (la hora cambia cada día y con el cambio horario) y avisar cuando haya que renovar algo una vez al año.

## Objetivos
- PWA instalable (iPhone 16 + PC Windows 11), interfaz moderna, intuitiva, verde esmeralda, en español.
- Horas calculadas en el dispositivo (adhan-js), sin internet ni servidor.
- Avisos fiables con el móvil bloqueado mediante el Calendario nativo de iOS: la app genera un `.ics` de 12 meses con una alerta por rezo.
- Renovación anual: el propio `.ics` incluye un evento "Renueva tus rezos" ~14 días antes del final, con alerta, y la app muestra un banner cuando quedan < 21 días.
- Botón "Probar aviso" (evento a +2 min) para verificar que el iPhone avisa antes de importar el año.
- Brújula qibla: flecha hacia la Meca, se ilumina al estar alineada.

## No objetivos / anti-objetivos
Cuentas, anuncios, servidor, audio de adhan, Android, notificaciones push, app nativa. Fracaso = que un aviso llegue a una hora equivocada o que se duplique al renovar.

## Decisiones (del asistente, corregibles en Ajustes)
- Huelva por defecto (37.2614, -6.9447), zona Europe/Madrid, método Liga Mundial Musulmana, Asr estándar.
- Eventos en UTC (el cambio horario se resuelve solo). UID fijo por rezo y día para que reimportar actualice en vez de duplicar (a comprobar en la prueba real).
- Importar a un calendario aparte llamado "Rezos".
- Salida del sol: solo informativa, sin alerta.
- HTML/JS/CSS puros + esbuild para empaquetar; hospedaje GitHub Pages vía GitHub Actions.

## Enfoques considerados
A) PWA + calendario nativo (elegido): fiable, sin coste, sin servidor; tono estándar de iOS. B) PWA + Web Push: requiere servidor, entrega "a mejor esfuerzo" en iOS. C) App nativa Swift: requiere Mac o 99 €/año.

## Qué solo puede verificar el usuario
Que el iPhone muestre la alerta de un `.ics` importado y que reimportar no duplique.
