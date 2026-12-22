/*
 * ลำดับกาล — เซิร์ฟเวอร์ Node.js ไม่ต้องติดตั้งแพ็กเกจเพิ่ม
 * - เสิร์ฟหน้าเว็บ (index.html, assets/, data/)
 * - REST API อ่านอย่างเดียวจาก data/events.js
 *
 * รัน: node server.js   (หรือ npm start)   แล้วเปิด http://localhost:3000
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const DATA = require('./data/events.js');
const { COUNTRIES } = require('./data/world.js');

// รวมเนื้อหารายประเทศทุกไฟล์ใน data/countries แล้วเติม region จากประเทศแรก
const C_BY = new Map(COUNTRIES.map((c) => [c.code, c]));
for (const f of fs.readdirSync(path.join(__dirname, 'data', 'countries')).filter((n) => n.endsWith('.js')).sort()) {
  DATA.events.push(...require('./data/countries/' + f));
}
DATA.events.forEach((e) => {
  e.countries = e.countries || [];
  e.links = e.links || [];
  if (!e.region) e.region = e.countries.length ? C_BY.get(e.countries[0]).r : 'glb';
});

// เนื้อหาละเอียดรายประเทศ (ผู้ปกครองทุกพระองค์ ราชวงศ์ สงคราม ฯลฯ) จาก data/full/*.js
const FULL = {};
for (const f of fs.readdirSync(path.join(__dirname, 'data', 'full')).filter((n) => n.endsWith('.js') && n !== 'index.js')) {
  const d = require('./data/full/' + f);
  FULL[d.code] = d;
}

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = new Set(['index.html', 'credits.html', 'assets', 'data']);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

const eraOf = (y) => DATA.eras.find((e) => y >= e.from && y <= e.to);
const list = (v) => (v ? String(v).split(',').map((s) => s.trim()).filter(Boolean) : []);

function send(res, code, body, type) {
  res.writeHead(code, {
    'Content-Type': type || MIME['.json'],
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function searchText(e) {
  const text = [e.title, e.summary, e.detail, e.why, e.aka || '', e.countries.map((c) => C_BY.get(c).th + ' ' + C_BY.get(c).en).join(' ')].join(' ');
  const extra = Object.entries(DATA.aliases || {}).filter(([en]) => text.includes(en)).flatMap(([, th]) => th);
  return (text + ' ' + extra.join(' ')).toLowerCase();
}

/** GET /api/events?region=sea,eas&theme=pol&era=med&from=1200&to=1800&q=อยุธยา&journey=thai */
function queryEvents(params) {
  const regions = list(params.get('region'));
  const countries = list(params.get('country')).map((c) => c.toUpperCase());
  const themes = list(params.get('theme'));
  const eras = list(params.get('era'));
  const from = params.has('from') ? Number(params.get('from')) : -Infinity;
  const to = params.has('to') ? Number(params.get('to')) : Infinity;
  const q = (params.get('q') || '').trim().toLowerCase();
  const journey = DATA.journeys.find((j) => j.id === params.get('journey'));
  const ids = list(params.get('ids'));

  let items = DATA.events.slice().sort((a, b) => a.y - b.y);
  if (journey) items = items.filter((e) => journey.ids.includes(e.id));
  if (ids.length) items = items.filter((e) => ids.includes(e.id));
  return items.filter((e) =>
    (!regions.length || regions.includes(e.region)) &&
    (!countries.length || e.countries.some((c) => countries.includes(c))) &&
    (!themes.length || e.themes.some((t) => themes.includes(t))) &&
    (!eras.length || eras.includes(eraOf(e.y).id)) &&
    e.y >= from && e.y <= to &&
    (!q || searchText(e).includes(q))
  );
}

function handleApi(url, res) {
  const parts = url.pathname.replace(/\/+$/, '').split('/').slice(2); // หลัง /api
  const [resource, id] = parts;

  if (resource === 'meta' && !id) {
    return send(res, 200, { regions: DATA.regions, themes: DATA.themes, eras: DATA.eras, total: DATA.events.length });
  }
  if (resource === 'countries' && !id) {
    const items = COUNTRIES.map(({ code, th, en, r, cap }) => ({ code, th, en, region: r, capital: cap && cap[0], events: DATA.events.filter((e) => e.countries.includes(code)).length }));
    return send(res, 200, { count: items.length, items });
  }
  if (resource === 'countries' && id) {
    const c = C_BY.get(id.toUpperCase());
    if (!c) return send(res, 404, { error: 'not_found', message: 'ไม่พบประเทศ ' + id });
    const events = DATA.events.filter((e) => e.countries.includes(c.code)).sort((a, b) => a.y - b.y);
    return send(res, 200, { code: c.code, th: c.th, en: c.en, region: c.r, capital: c.cap && { name: c.cap[0], lat: c.cap[1], lng: c.cap[2] }, count: events.length, events });
  }
  if (resource === 'events' && !id) {
    const items = queryEvents(url.searchParams);
    return send(res, 200, { count: items.length, items });
  }
  if (resource === 'events' && id) {
    const e = DATA.events.find((x) => x.id === id);
    if (!e) return send(res, 404, { error: 'not_found', message: 'ไม่พบเหตุการณ์ ' + id });
    const related = DATA.events.filter((x) => x.id !== e.id && (e.links.includes(x.id) || x.links.includes(e.id)));
    return send(res, 200, { ...e, era: eraOf(e.y).id, related: related.map((r) => ({ id: r.id, y: r.y, title: r.title })) });
  }
  /** GET /api/full/CN?kind=ruler&period=tang&q=taizong  ผู้ปกครองและเหตุการณ์ละเอียดของประเทศ */
  if (resource === 'full' && !id) {
    return send(res, 200, { items: Object.values(FULL).map((d) => ({ code: d.code, count: d.items.length, kinds: d.kinds, periods: d.periods.map(({ id: pid, name, en, from_, to }) => ({ id: pid, name, en, from: from_, to })) })) });
  }
  if (resource === 'full' && id) {
    const d = FULL[id.toUpperCase()];
    if (!d) return send(res, 404, { error: 'not_found', message: 'ยังไม่มีเนื้อหาละเอียดของ ' + id });
    const p = url.searchParams;
    const kinds = list(p.get('kind'));
    const periods = list(p.get('period'));
    const q = (p.get('q') || '').trim().toLowerCase();
    const items = d.items.filter((e) =>
      (!kinds.length || kinds.includes(e.kind)) &&
      (!periods.length || periods.includes(e.period)) &&
      (!q || [e.title, e.summary, e.aka || '', e.ruler ? e.ruler.pers + ' ' + e.ruler.state : ''].join(' ').toLowerCase().includes(q)));
    return send(res, 200, { code: d.code, kinds: d.kinds, periods: d.periods, count: items.length, items });
  }
  if (resource === 'journeys' && !id) {
    return send(res, 200, { count: DATA.journeys.length, items: DATA.journeys });
  }
  if (resource === 'journeys' && id) {
    const j = DATA.journeys.find((x) => x.id === id);
    if (!j) return send(res, 404, { error: 'not_found', message: 'ไม่พบเส้นทาง ' + id });
    const events = j.ids.map((x) => DATA.events.find((e) => e.id === x)).filter(Boolean).sort((a, b) => a.y - b.y);
    return send(res, 200, { ...j, events });
  }
  return send(res, 404, { error: 'not_found', message: 'ไม่มีเส้นทาง API นี้' });
}

function handleStatic(url, res) {
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
  const top = rel.split('/')[0];
  if (!PUBLIC.has(top)) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');

  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep)) return send(res, 403, 'Forbidden', 'text/plain; charset=utf-8');

  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
    send(res, 200, buf, MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
  });
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'method_not_allowed' });
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch (_) { return send(res, 400, { error: 'bad_request' }); }
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return handleApi(url, res);
  return handleStatic(url, res);
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`ลำดับกาล พร้อมใช้งานที่ http://localhost:${PORT}`));
}

module.exports = { server, queryEvents };
