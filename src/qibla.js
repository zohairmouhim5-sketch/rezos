import { Coordinates, Qibla } from 'adhan';

export function qiblaBearing(lat, lon) {
  return Qibla(new Coordinates(lat, lon));
}

// Diferencia en grados (-180..180) para ir de `heading` a `target`; positivo = girar a la derecha.
export function angleDelta(heading, target) {
  return ((((target - heading) % 360) + 540) % 360) - 180;
}

// Rumbo del dispositivo (0 = norte, sentido horario) o null si el evento no trae brújula real.
export function headingFromEvent(e) {
  if (typeof e.webkitCompassHeading === 'number') return e.webkitCompassHeading; // iOS
  if (e.type === 'deviceorientationabsolute' && typeof e.alpha === 'number') return (360 - e.alpha) % 360;
  return null;
}

export function smoothAngle(prev, next, alpha = 0.3) {
  return (prev + alpha * angleDelta(prev, next) + 360) % 360;
}

// Suavizado del rumbo: el sensor del iPhone llega ~60 veces/s con ruido de varios grados.
export const HEADING_ALPHA = 0.12;
const ALIGN_ENTER = 5;
const ALIGN_EXIT = 8;

// Ángulo continuo más cercano a `prev` equivalente a `angle` (evita que la rotación dé la vuelta entera).
export function unwrap(prev, angle) {
  return prev + angleDelta(prev, angle);
}

export function isAligned(delta, wasAligned) {
  return Math.abs(delta) < (wasAligned ? ALIGN_EXIT : ALIGN_ENTER);
}
