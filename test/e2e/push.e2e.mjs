// Worker real en local (wrangler dev) + receptor push local que descifra los avisos.
// Uso: node test/e2e/push.e2e.mjs   (tarda ~1,5 min: el aviso de prueba sale al minuto)
import { spawn } from 'node:child_process';
import http from 'node:http';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import ece from 'http_ece';

const PORT = 8799;
const BASE = `http://localhost:${PORT}`;
const received = [];
const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
const auth = crypto.randomBytes(16);

let failHits = 0;
const receiver = http.createServer((req, res) => {
  if (req.url.includes('/fail')) { failHits++; req.resume(); res.writeHead(500); return res.end(); }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const plain = ece.decrypt(Buffer.concat(chunks), { version: 'aes128gcm', privateKey: ecdh, authSecret: auth });
    received.push({ path: req.url, headers: req.headers, msg: JSON.parse(plain.toString('utf8')) });
    res.writeHead(201); res.end();
  });
});
await new Promise((r) => receiver.listen(0, r));
const RPORT = receiver.address().port;

const dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--var', 'ALLOW_LOCAL_PUSH:1', '--persist-to', '/tmp/rezos-wrangler-state'], { env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = ''; dev.stdout.on('data', (d) => (log += d)); dev.stderr.on('data', (d) => (log += d));
const stop = (code) => { try { process.kill(-dev.pid, 'SIGTERM'); } catch {} receiver.close(); process.exit(code); }; // mata wrangler y workerd
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (path, body) => fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const sub = (n) => ({ endpoint: `http://localhost:${RPORT}/push/${n}`, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } });

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(BASE + '/api/vapid')).ok) break; } catch {}
    if (i > 120) throw new Error('wrangler dev no arrancó:\n' + log.slice(-2000));
    await sleep(1000);
  }
  // La app se sirve desde el mismo Worker
  assert.equal((await fetch(BASE + '/')).status, 200);
  assert.equal((await fetch(BASE + '/app.js')).status, 200);

  const { publicKey } = await (await fetch(BASE + '/api/vapid')).json();
  assert.equal(Buffer.from(publicKey, 'base64url').length, 65);
  assert.equal((await (await fetch(BASE + '/api/vapid')).json()).publicKey, publicKey, 'clave VAPID estable');

  // Endpoints no permitidos y datos inválidos
  assert.equal((await post('/api/subscribe', { subscription: { endpoint: 'https://evil.example.com/x', keys: sub(0).keys } })).status, 400);
  assert.equal((await post('/api/subscribe', { nada: 1 })).status, 400);
  // C1: claves basura se rechazan al suscribir
  assert.equal((await post('/api/subscribe', { subscription: { endpoint: sub(9).endpoint, keys: { p256dh: 'BPk', auth: 'au' } } })).status, 400);
  assert.equal((await post('/api/test', { endpoint: 'http://localhost:1/nunca' })).status, 404);

  // Suscribir + prueba (llega en ~1 min, cifrada y firmada)
  const settings = { city: 'Huelva', lat: 37.2614, lon: -6.9447, timeZone: 'Europe/Madrid', method: 'MuslimWorldLeague', madhab: 'Shafi' };
  assert.equal((await post('/api/subscribe', { subscription: sub(1), settings })).status, 200);
  // Un dispositivo cuyo servicio push falla siempre (500)
  const failSub = { ...sub(0), endpoint: `http://localhost:${RPORT}/fail` };
  assert.equal((await post('/api/subscribe', { subscription: failSub, settings })).status, 200);
  assert.equal((await post('/api/test', { endpoint: failSub.endpoint })).status, 200);
  const t = await (await post('/api/test', { endpoint: sub(1).endpoint })).json();
  assert.ok(t.ok && t.at > Date.now());
  for (let i = 0; i < 100 && !received.length; i++) await sleep(1000);
  assert.equal(received.length, 1, 'llega el aviso de prueba\n' + log.slice(-1500));
  assert.equal(received[0].msg.title, 'Aviso de prueba');
  assert.match(received[0].headers.authorization, /^vapid t=.+, k=/);
  assert.equal(received[0].headers['content-encoding'], 'aes128gcm');
  await sleep(3000);
  assert.equal(received.length, 1, 'la prueba no se repite');

  // I1: el fallo se reintenta cada minuto, no en bucle
  await sleep(70_000);
  assert.ok(failHits >= 2 && failHits <= 3, `reintentos del dispositivo que falla: ${failHits}`);
  assert.equal(received.length, 1, 'el aviso correcto no se repite por los reintentos del otro');
  assert.equal((await post('/api/unsubscribe', { endpoint: failSub.endpoint })).status, 200);

  // Límite de 5 dispositivos
  for (let n = 2; n <= 5; n++) assert.equal((await post('/api/subscribe', { subscription: sub(n), settings })).status, 200);
  assert.equal((await post('/api/subscribe', { subscription: sub(6), settings })).status, 429);
  // Re-suscribir uno existente (cambio de ajustes) sigue permitido
  assert.equal((await post('/api/subscribe', { subscription: sub(1), settings: { ...settings, lat: 40.4 } })).status, 200);
  for (let n = 1; n <= 5; n++) assert.equal((await post('/api/unsubscribe', { endpoint: sub(n).endpoint })).status, 200);
  assert.equal((await post('/api/test', { endpoint: sub(1).endpoint })).status, 404, 'tras desactivar ya no existe');

  console.log('E2E Worker push OK');
  stop(0);
} catch (e) {
  console.error(e); stop(1);
}
