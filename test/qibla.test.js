import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qiblaBearing, angleDelta } from '../src/qibla.js';

test('qiblaBearing desde Huelva apunta al este-sureste', () => {
  const b = qiblaBearing(37.2614, -6.9447);
  assert.ok(b > 96 && b < 102, `bearing ${b}`);
});
test('angleDelta gira por el camino corto a la derecha', () => assert.equal(angleDelta(350, 10), 20));
test('angleDelta gira por el camino corto a la izquierda', () => assert.equal(angleDelta(10, 350), -20));
test('angleDelta alineado es 0', () => assert.equal(angleDelta(90, 90), 0));

import { headingFromEvent, smoothAngle } from '../src/qibla.js';

test('headingFromEvent: iOS usa webkitCompassHeading', () => {
  assert.equal(headingFromEvent({ type: 'deviceorientation', webkitCompassHeading: 123.5 }), 123.5);
});
test('headingFromEvent: deviceorientationabsolute convierte alpha a rumbo', () => {
  assert.equal(headingFromEvent({ type: 'deviceorientationabsolute', alpha: 90 }), 270);
  assert.equal(headingFromEvent({ type: 'deviceorientationabsolute', alpha: 0 }), 0);
});
test('headingFromEvent: alpha relativo (sin brújula real) se ignora', () => {
  assert.equal(headingFromEvent({ type: 'deviceorientation', alpha: 45, absolute: false }), null);
  assert.equal(headingFromEvent({ type: 'deviceorientation', alpha: null }), null);
});
test('smoothAngle cruza el norte por el camino corto', () => {
  const r = smoothAngle(350, 10, 0.5);
  assert.ok(r === 0 || r > 359.99 || r < 0.01, `resultado ${r}`);
});
test('smoothAngle con alpha 1 devuelve el nuevo valor', () => assert.equal(smoothAngle(10, 200, 1), 200));

import { HEADING_ALPHA, unwrap, isAligned } from '../src/qibla.js';

test('el filtro deja la brújula quieta con el ruido típico del sensor (±3°)', () => {
  let h = 100;
  const out = [];
  for (let i = 0; i < 400; i++) { h = smoothAngle(h, 100 + (i % 2 ? 3 : -3), HEADING_ALPHA); out.push(h); }
  const tail = out.slice(-100);
  assert.ok(Math.max(...tail) - Math.min(...tail) < 0.5, `oscila ${Math.max(...tail) - Math.min(...tail)}°`);
});
test('unwrap: ángulo continuo sin saltos de 360° al cruzar el norte', () => {
  assert.equal(unwrap(359.5, 0.5), 360.5);
  assert.equal(unwrap(-10, 175), -185);
  assert.equal(unwrap(720.2, 1), 721);
  assert.equal(unwrap(0, 90), 90);
});
test('isAligned con margen: entra a menos de 5°, sale a más de 8°', () => {
  assert.equal(isAligned(4, false), true);
  assert.equal(isAligned(6, false), false);
  assert.equal(isAligned(-7, true), true);
  assert.equal(isAligned(9, true), false);
});
