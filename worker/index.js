import { DurableObject } from 'cloudflare:workers';
import { generateVapidKeys, buildPushRequest } from './webpush.js';
import { dueEvents, nextWakeup, isAllowedEndpoint, messageFor, pruneSent } from './schedule.js';
import { DEFAULTS, METHODS } from '../src/prayers.js';

const SUBJECT = 'https://rezos.zohairmouhim5.workers.dev';
const MAX_SUBS = 5;
const RETRY_MS = 60_000;

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname.startsWith('/api/')) {
      return env.HUB.get(env.HUB.idFromName('hub')).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};

function sanitizeSettings(s = {}) {
  const num = (v, min, max, def) => (typeof v === 'number' && v >= min && v <= max ? v : def);
  let timeZone = DEFAULTS.timeZone;
  try { if (typeof s.timeZone === 'string') { new Intl.DateTimeFormat('es', { timeZone: s.timeZone }); timeZone = s.timeZone; } } catch { /* zona no válida */ }
  return {
    city: typeof s.city === 'string' ? s.city.slice(0, 40) : DEFAULTS.city,
    lat: num(s.lat, -90, 90, DEFAULTS.lat),
    lon: num(s.lon, -180, 180, DEFAULTS.lon),
    timeZone,
    method: Object.hasOwn(METHODS, s.method) ? s.method : DEFAULTS.method,
    madhab: s.madhab === 'Hanafi' ? 'Hanafi' : 'Shafi',
  };
}

async function idFor(endpoint) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)));
  return [...h.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class RezosHub extends DurableObject {
  async keys() {
    let k = await this.ctx.storage.get('vapid');
    if (!k) { k = await generateVapidKeys(); await this.ctx.storage.put('vapid', k); }
    return k;
  }

  async subs() { return (await this.ctx.storage.get('subs')) || {}; }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    try {
      if (path === '/api/vapid' && request.method === 'GET') return json({ publicKey: (await this.keys()).publicKey });
      if (request.method !== 'POST') return json({ error: 'método no permitido' }, 405);
      const body = await request.json().catch(() => null);
      if (!body) return json({ error: 'JSON no válido' }, 400);
      const subs = await this.subs();

      if (path === '/api/subscribe') {
        const s = body.subscription;
        const valid = s && typeof s.endpoint === 'string' && typeof s.keys?.p256dh === 'string' && typeof s.keys?.auth === 'string';
        if (!valid || !isAllowedEndpoint(s.endpoint, this.env.ALLOW_LOCAL_PUSH === '1')) return json({ error: 'suscripción no válida' }, 400);
        const id = await idFor(s.endpoint);
        if (!subs[id] && Object.keys(subs).length >= MAX_SUBS) return json({ error: 'límite de dispositivos alcanzado' }, 429);
        subs[id] = {
          id,
          subscription: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } },
          settings: sanitizeSettings(body.settings),
          lastSent: subs[id]?.lastSent || {},
          testAt: subs[id]?.testAt || null,
        };
        await this.ctx.storage.put('subs', subs);
        await this.reschedule();
        return json({ ok: true });
      }

      const id = typeof body.endpoint === 'string' ? await idFor(body.endpoint) : null;
      if (path === '/api/unsubscribe') {
        if (id) delete subs[id];
        await this.ctx.storage.put('subs', subs);
        await this.reschedule();
        return json({ ok: true });
      }
      if (path === '/api/test') {
        if (!id || !subs[id]) return json({ error: 'este dispositivo no tiene avisos activos' }, 404);
        subs[id].testAt = Date.now() + 60_000;
        await this.ctx.storage.put('subs', subs);
        await this.reschedule();
        return json({ ok: true, at: subs[id].testAt });
      }
      return json({ error: 'no encontrado' }, 404);
    } catch (e) {
      console.error('api', e);
      return json({ error: 'error interno' }, 500);
    }
  }

  async reschedule(retry = false) {
    const now = new Date();
    const next = nextWakeup(now, Object.values(await this.subs()));
    let at = next ? next.getTime() : null;
    if (retry) at = Math.min(at ?? Infinity, now.getTime() + RETRY_MS);
    if (at === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(at);
  }

  async alarm() {
    const now = new Date();
    const subs = await this.subs();
    const keys = await this.keys();
    let retry = false;
    for (const s of Object.values(subs)) {
      for (const ev of dueEvents(now, s)) {
        const msg = messageFor(ev, s.settings);
        const { url, init } = await buildPushRequest(s.subscription, JSON.stringify(msg), keys, SUBJECT, now);
        let res = null;
        try { res = await fetch(url, init); } catch (e) { console.error('push', e); }
        if (res && (res.status === 404 || res.status === 410)) { delete subs[s.id]; break; } // suscripción caducada
        if (res && res.ok) {
          if (ev.key === 'test') s.testAt = null;
          else s.lastSent[ev.key] = 1;
        } else {
          console.error('push fallido', res && res.status);
          retry = true;
        }
      }
      if (s.testAt && s.testAt < now.getTime() - 10 * 60_000) s.testAt = null; // prueba caducada
      if (subs[s.id]) s.lastSent = pruneSent(s.lastSent, now, s.settings.timeZone);
    }
    await this.ctx.storage.put('subs', subs);
    await this.reschedule(retry);
  }
}
