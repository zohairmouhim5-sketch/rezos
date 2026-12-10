import { Coordinates, Qibla } from 'adhan';

export function qiblaBearing(lat, lon) {
  return Qibla(new Coordinates(lat, lon));
}

// Diferencia en grados (-180..180) para ir de `heading` a `target`; positivo = girar a la derecha.
export function angleDelta(heading, target) {
  return ((((target - heading) % 360) + 540) % 360) - 180;
}
