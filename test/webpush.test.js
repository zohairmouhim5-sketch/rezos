import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import ece from 'http_ece';
import { generateVapidKeys, encryptPayload, vapidHeaders, buildPushRequest } from '../worker/webpush.js';

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const client = () => {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return { ecdh, auth, p256dh: b64url(ecdh.getPublicKey()), authB64: b64url(auth) };
};

test('encryptPayload es descifrable por un receptor estándar (RFC 8291)', async () => {
  const c = client();
  const body = await encryptPayload('{"title":"Hora de Asr","body":"15:56 · Huelva ñ"}', c.p256dh, c.authB64);
  const plain = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: c.ecdh, authSecret: c.auth });
  assert.equal(plain.toString('utf8'), '{"title":"Hora de Asr","body":"15:56 · Huelva ñ"}');
});

test('generateVapidKeys: clave pública P-256 sin comprimir de 65 bytes', async () => {
  const k = await generateVapidKeys();
  assert.equal(Buffer.from(k.publicKey, 'base64url').length, 65);
  assert.equal(k.privateJwk.crv, 'P-256');
});

test('vapidHeaders: JWT firmado y verificable, aud = origen del endpoint', async () => {
  const k = await generateVapidKeys();
  const now = new Date('2026-12-10T12:00:00Z');
  const h = await vapidHeaders('https://web.push.apple.com/QGhJk/abc', k, 'https://rezos.zohairmouhim5.workers.dev', now);
  const m = h.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.ok(m, h.Authorization);
  assert.equal(m[2], k.publicKey);
  const [hd, pl, sig] = m[1].split('.');
  const claims = JSON.parse(Buffer.from(pl, 'base64url'));
  assert.equal(claims.aud, 'https://web.push.apple.com');
  assert.equal(claims.sub, 'https://rezos.zohairmouhim5.workers.dev');
  assert.ok(claims.exp > now / 1000 && claims.exp <= now / 1000 + 24 * 3600);
  const pub = await crypto.webcrypto.subtle.importKey('raw', Buffer.from(k.publicKey, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, Buffer.from(sig, 'base64url'), Buffer.from(`${hd}.${pl}`));
  assert.ok(ok, 'firma válida');
});

test('buildPushRequest: POST al endpoint con cabeceras de Web Push', async () => {
  const c = client();
  const k = await generateVapidKeys();
  const sub = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: c.p256dh, auth: c.authB64 } };
  const { url, init } = await buildPushRequest(sub, 'hola', k, 'https://rezos.zohairmouhim5.workers.dev', new Date());
  assert.equal(url, sub.endpoint);
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['Content-Encoding'], 'aes128gcm');
  assert.equal(init.headers.Urgency, 'high');
  assert.ok(Number(init.headers.TTL) > 0);
  const plain = ece.decrypt(Buffer.from(init.body), { version: 'aes128gcm', privateKey: c.ecdh, authSecret: c.auth });
  assert.equal(plain.toString(), 'hola');
});
