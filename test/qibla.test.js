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
