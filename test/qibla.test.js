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
