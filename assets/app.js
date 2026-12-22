/* ลำดับกาล: แอปฝั่งหน้าเว็บ (Vanilla JS ไม่ต้อง build)
 * state เดียว → render ทั้งหน้าใหม่เมื่อเปลี่ยนหน้า ตัวกรอง หรือศักราช
 * สถานะอยู่ใน URL hash: เปลี่ยนหน้า = เพิ่มประวัติของเบราว์เซอร์ (ปุ่มย้อนกลับใช้ได้), เปลี่ยนตัวกรอง = แก้ URL เดิม
 * หน้า: countries (ดัชนีประเทศ, หน้าแรก) | list (เส้นเวลาของโลก ประเทศ เรื่องเล่า Journey ผลค้นหา) | map
 */
(function () {
  'use strict';

  const D = window.HISTORY_DATA;
  const COUNTRIES = window.HISTORY_COUNTRIES || [];
  const WORLD = window.HISTORY_WORLD || null;
  const C_BY = new Map(COUNTRIES.map((c) => [c.code, c]));
  // รวมเนื้อหารายประเทศจาก data/countries/*.js และเติมค่าที่ไม่ได้ใส่
  (window.HISTORY_MORE || []).forEach((e) => D.events.push(e));
  D.events.forEach((e) => {
    e.countries = (e.countries || []).filter((c) => C_BY.has(c));
    e.links = e.links || [];
    if (!e.region) e.region = e.countries.length ? C_BY.get(e.countries[0]).r : 'glb';
  });
  const cName = (code) => (C_BY.get(code) || { th: code }).th;
  const EVENTS = D.events.slice().sort((a, b) => a.y - b.y);
  const BY_ID = new Map(EVENTS.map((e) => [e.id, e]));
  const ERA_BY_ID = new Map(D.eras.map((x) => [x.id, x]));
  // ชื่อที่คนไทยเรียกกัน นอกเหนือจากชื่อทางการ
  const AKA = { GB: 'อังกฤษ บริเตน สกอตแลนด์ เวลส์ uk england britain', US: 'อเมริกา usa', MM: 'พม่า burma', NL: 'ฮอลแลนด์ ฮอลันดา holland', KR: 'เกาหลี korea', KP: 'เกาหลี korea', TH: 'สยาม siam', CI: 'ไอวอรีโคสต์ ไอวอรี่โคสต์ ivory coast', SZ: 'สวาซิแลนด์ swaziland', CZ: 'เช็ก czech republic', CD: 'คองโก ซาอีร์ zaire congo', CG: 'คองโก congo', TL: 'ติมอร์ตะวันออก east timor', IR: 'เปอร์เซีย persia', LK: 'ลังกา ซีลอน ceylon', AE: 'ยูเออี ดูไบ uae dubai', TR: 'ตุรกี ตุรเคีย türkiye turkey', MK: 'มาซิโดเนีย macedonia', CV: 'กาบูเวร์ดี เคปเวิร์ด cape verde', TW: 'ฟอร์โมซา formosa', VA: 'วาติกัน vatican', RU: 'โซเวียต soviet' };
  const REGION_IDS = Object.keys(D.regions).filter((r) => r !== 'glb');
  // สีประจำภูมิภาค แบบแอตลาส: ใช้เหมือนกันทั้งดัชนี หน้าประเทศ เส้นเวลา และแผนที่ ตัวอักษรขาวอ่านได้บนทุกสี (คอนทราสต์ 5.3 ขึ้นไป)
  // ภาพและวิดีโอ (data/media.js): ใช้เฉพาะภาพที่สัญญาอนุญาตเปิดให้ใช้ซ้ำ ทุกภาพมีผู้สร้าง สัญญา และลิงก์ต้นทาง
  const MEDIA = window.HISTORY_MEDIA || { files: [], lic: [], img: {}, vid: {}, yt: {}, ref: {} };
  const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons/';
  const imgOf = (id) => { const f = MEDIA.files[MEDIA.img[id]]; return f ? { name: f[0], hash: f[1], w: f[2], h: f[3], by: f[4], lic: MEDIA.lic[f[5]] } : null; };
  function imgURL(m, width) {
    const n = encodeURIComponent(m.name.replace(/ /g, '_')), dir = m.hash[0] + '/' + m.hash + '/' + n;
    if (m.w <= width && !/\.svg$/i.test(m.name)) return COMMONS + dir;
    const ext = /\.svg$/i.test(m.name) ? '.png' : '';
    return COMMONS + 'thumb/' + dir + '/' + width + 'px-' + (m.name.length > 160 ? 'thumbnail.jpg' : n) + ext;
  }
  const filePage = (m) => 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(m.name.replace(/ /g, '_'));
  const wikiURL = (ref) => { const th = ref.startsWith('th:'); const t = th ? ref.slice(3) : ref; return 'https://' + (th ? 'th' : 'en') + '.wikipedia.org/wiki/' + encodeURIComponent(t.replace(/ /g, '_')); };
  const refOf = (e) => e.src || MEDIA.ref[e.id] || '';
  // ภาพย่อ: ถ้าโหลดไม่ได้ให้ซ่อน พื้นที่ยังเท่าเดิม
  const thumb = (id, width, cls) => { const m = imgOf(id); return m ? `<img class="${cls}" src="${imgURL(m, width)}" alt="" loading="lazy" decoding="async" data-img>` : ''; };
  // เครดิตย่อใต้ภาพเล็ก: ผู้สร้างและสัญญา กดไปหน้าต้นทางได้
  const credit = (id, cls, attrs) => { const m = imgOf(id); return m ? `<a class="${cls}" href="${filePage(m)}" target="_blank" rel="noopener" title="ภาพ: ${esc(m.by)}, ${esc(m.lic[0])}, Wikimedia Commons" ${attrs || ''}><span>ภาพ: ${esc(m.by)}</span><span>${esc(m.lic[0])}</span></a>` : ''; };
  document.addEventListener('error', (ev) => { if (ev.target.matches && ev.target.matches('img[data-img]')) ev.target.classList.add('is-off'); }, true);

  const TONES = { sea: '#00756b', eas: '#b8322a', sas: '#a85400', mde: '#7a3e8f', cas: '#7d6608', eur: '#2f4fa8', afr: '#4a7212', ame: '#a62d5c', oce: '#00719c', glb: '#2c3b91' };
  const STORY_TONES = { thai: TONES.sea, knowledge: TONES.eur, empires: TONES.eas, freedom: TONES.mde, connected: TONES.oce };
  const STORY_IMG = { thai: 'ayutthaya', knowledge: 'gutenberg', empires: 'constantinople', freedom: 'french', connected: 'zhenghe' };
  const tone = (c) => `style="--tone:${c}"`;
  const STORE_KEY = 'lamdabkan:v1';
  const MOBILE = window.matchMedia('(max-width: 899px)');

  const $ = (s) => document.querySelector(s);
  const el = {
    q: $('#q'), nav: $('#nav'), search: $('#search'), sres: $('#sres'),
    layout: $('#layout'), side: $('#side'), list: $('#list'), detail: $('#detail')
  };

  /* ---------- storage ---------- */
  function readStore() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (_) { return {}; }
  }
  function writeStore() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ cal: state.cal, mine: state.mine, layer: LMAP.layer, globe: LMAP.globe, last: state.last })); } catch (_) { /* private mode */ }
  }

  const stored = readStore();
  const state = {
    cal: stored.cal === 'be' ? 'be' : 'ce',
    mine: Array.isArray(stored.mine) ? stored.mine.filter((id) => typeof id === 'string') : [],   // ตรวจกับข้อมูลจริงตอนเริ่มหลังโหลดเนื้อหาละเอียด
    view: 'countries',         // countries | list | map
    journey: 'all',            // all | <preset id> | mine | shared | c:<รหัสประเทศ>  (ใช้เมื่อ view = list)
    shared: [],
    eras: new Set(), regions: new Set(), themes: new Set(), kinds: new Set(),
    q: '', sel: null, shareMsg: '',
    cf: { q: '', r: '', era: '', t: '', s: '' },   // ค้นหาและกรองดัชนีประเทศหน้าแรก
    last: stored.last && stored.last.hash ? stored.last : null   // เรื่องล่าสุดที่เปิดอ่าน { hash, title, page, pos }
  };

  /* ---------- helpers ---------- */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => n.toLocaleString('en-US');
  const eraOf = (y) => D.eras.find((x) => y >= x.from && y <= x.to) || (y < 0 ? D.eras[0] : D.eras[D.eras.length - 1]);
  const byYear = (a, b) => a.y - b.y;

  function ceLabel(e) {
    if (e.label) return e.label;
    return (e.approx ? 'ราว ' : '') + (e.y > 0 ? 'ค.ศ. ' + e.y : num(-e.y) + ' ปีก่อน ค.ศ.');
  }
  function beLabel(e) {
    if (e.labelBE) return e.labelBE;
    const pre = e.approx ? 'ราว ' : '';
    if (e.y > 0) return pre + 'พ.ศ. ' + (e.y + 543);
    const be = 544 + e.y; // ไม่มีปีศูนย์
    return be > 0 ? pre + 'พ.ศ. ' + be : pre + num(1 - be) + ' ปีก่อน พ.ศ.';
  }
  const primaryYear = (e) => (state.cal === 'ce' ? ceLabel(e) : beLabel(e));
  const secondaryYear = (e) => (state.cal === 'ce' ? beLabel(e) : ceLabel(e));

  function yearsBetween(a, b) {
    return b.y - a.y - (a.y < 0 && b.y > 0 ? 1 : 0);
  }
  function gapText(a, b) {
    const d = yearsBetween(a, b);
    return d === 0 ? 'ปีเดียวกัน' : 'ผ่านไป ' + num(d) + ' ปี';
  }

  const ALIASES = Object.entries(D.aliases || {});
  function hayOf(e) {
    const r = e.ruler;
    const text = [
      e.title, e.summary, e.detail || '', e.why || '', D.regions[e.region] || '',
      e.countries.map((c) => cName(c) + ' ' + C_BY.get(c).en).join(' '),
      e.aka || '', r ? [r.state, r.pers, r.zh, r.tzh, r.rel].join(' ') : '',
      e.themes.map((t) => D.themes[t]).join(' '),
      ceLabel(e), beLabel(e), String(e.y), String(e.y + 543)
    ].join(' ');
    // เติมคำสะกดภาษาไทยของชื่อภาษาอังกฤษ เพื่อให้ค้นด้วยภาษาไทยได้
    const extra = ALIASES.filter(([en]) => text.includes(en)).flatMap(([, th]) => th);
    return (text + ' ' + extra.join(' ')).toLowerCase();
  }
  const HAY = new Map(EVENTS.map((e) => [e.id, hayOf(e)]));

  /* ---------- เนื้อหาละเอียดรายประเทศ (data/full/*.js) โหลดเมื่อเปิดประเทศนั้นหรือค้นหา ---------- */
  const FULL_INDEX = window.HISTORY_FULL_INDEX || {};
  const FULL = {};
  const BACK = new Map();
  const KIND_LABEL = {
    dyn: 'ราชวงศ์และยุคสมัย', ruler: 'ผู้ปกครองและผู้นำ', war: 'สงครามและการรบ',
    rev: 'การเมือง การปฏิวัติ และกบฏ', trt: 'สนธิสัญญาและการทูต', dis: 'ภัยพิบัติ',
    soc: 'สังคมและวิถีชีวิต', cul: 'วัฒนธรรม ศาสนา และวิทยาการ', per: 'บุคคลสำคัญ', hl: 'เหตุการณ์เด่น'
  };
  const KIND_ORDER = Object.keys(KIND_LABEL);
  const kindOf = (e) => e.kind || 'hl';
  const fullCodeOf = (id) => {
    const m = /^([a-z]{2})-(?:r-|p-|l-|n-|s-|c-|x-|e\d)/.exec(id || '');
    return m && FULL_INDEX[m[1].toUpperCase()] ? m[1].toUpperCase() : null;
  };

  function registerFull(d) {
    if (!d || FULL[d.code]) return;
    d.pIdx = new Map(d.periods.map((p, i) => [p.id, i]));
    d.pBy = new Map(d.periods.map((p) => [p.id, p]));
    d.items.forEach((e) => {
      e.countries = (e.countries || []).filter((c) => C_BY.has(c));
      e.links = e.links || [];
      e.themes = e.themes || ['soc'];
      e.region = e.countries.length ? C_BY.get(e.countries[0]).r : 'glb';
      BY_ID.set(e.id, e);
      e.links.forEach((l) => { if (!BACK.has(l)) BACK.set(l, []); BACK.get(l).push(e.id); });
    });
    d.items.forEach((e) => HAY.set(e.id, hayOf(e)));
    FULL[d.code] = d;
  }
  const fullLoads = {};
  function loadFull(codes, cb) {
    const want = codes.filter((c) => FULL_INDEX[c] && !FULL[c]);
    if (!want.length) { cb(); return; }
    let left = want.length;
    const done = () => { if (--left === 0) cb(); };
    want.forEach((c) => {
      if (window.HISTORY_FULL && window.HISTORY_FULL[c]) { registerFull(window.HISTORY_FULL[c]); done(); return; }
      if (!fullLoads[c]) {
        fullLoads[c] = [];
        const s = document.createElement('script');
        s.src = 'data/full/' + FULL_INDEX[c].file + '.js';
        const fin = () => { registerFull((window.HISTORY_FULL || {})[c]); const q = fullLoads[c]; fullLoads[c] = null; q.forEach((f) => f()); };
        s.onload = fin; s.onerror = fin;
        document.head.appendChild(s);
      }
      if (fullLoads[c]) fullLoads[c].push(done); else done();
    });
  }
  // ยุคของรายการหนึ่งตามเส้นเวลาของประเทศนั้น (ใช้กับเหตุการณ์เด่นที่ไม่ได้ระบุยุคไว้)
  function periodOf(e, F) {
    if (e.period && F.pIdx.has(e.period)) return e.period;
    let cur = F.periods[0].id;
    F.periods.forEach((p) => { if (!p.par && p.from_ <= e.y) cur = p.id; });
    return cur;
  }
  function fullList(code) {
    const F = FULL[code];
    if (F.list) return F.list;
    const extra = EVENTS.filter((e) => e.countries.includes(code));
    const ko = (e) => (e.kind === 'dyn' ? 0 : e.kind === 'ruler' ? 1 : 2);
    const all = F.items.concat(extra);
    F.list = F.periods.length
      ? all.map((e) => [F.pIdx.get(periodOf(e, F)), e]).sort((a, b) => a[0] - b[0] || a[1].y - b[1].y || ko(a[1]) - ko(b[1])).map((x) => x[1])
      : all.sort((a, b) => a.y - b.y || ko(a) - ko(b));
    return F.list;
  }
  const countryFull = () => { const cc = currentCountry(); return cc && FULL[cc.code] ? FULL[cc.code] : null; };
  // ผู้ปกครองตามสายราชวงศ์ใช้คำราชาศัพท์ ส่วนตำแหน่งทางการเมือง (office) ใช้คำทั่วไป
  const verb = (e) => (e.ruler && e.ruler.office ? 'ดำรงตำแหน่ง' : 'ครองราชย์');
  function reignYears(e) {
    if (e.end == null) return e.ruler && e.ruler.cur ? verb(e) + 'ตั้งแต่ ' + primaryYear({ y: e.y }) : '';
    const n = e.end - e.y - (e.y < 0 && e.end > 0 ? 1 : 0);
    return n < 1 ? verb(e) + 'ไม่ถึงปี' : verb(e) + ' ' + (e.approx ? 'ราว ' : '') + num(n) + ' ปี';
  }

  // ไอคอนเฉพาะปุ่มควบคุมมาตรฐานที่คนจำได้ทันที (ลูกศร เต็มจอ เล่น/หยุด) ไม่มีไอคอนประดับ
  const icon = {
    left: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>',
    right: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>',
    expand: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/></svg>',
    shrink: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5"/></svg>',
    mark: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5h8v11L8 10.6 4 13.5z"/></svg>',
    play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7-4.5z" fill="currentColor" stroke="none"/></svg>',
    pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 3.5v9M10.5 3.5v9" stroke-width="2.2"/></svg>'
  };

  /* ---------- data selection ---------- */
  const currentPreset = () => D.journeys.find((j) => j.id === state.journey) || null;
  const currentCountry = () => (state.journey.startsWith('c:') ? C_BY.get(state.journey.slice(2)) || null : null);
  const EV_BY_C = new Map(COUNTRIES.map((c) => [c.code, []]));
  EVENTS.forEach((e) => e.countries.forEach((c) => EV_BY_C.get(c).push(e)));
  // จำนวนและปีของทุกรายการในประเทศ รวมเนื้อหาละเอียดที่ยังไม่ได้โหลด (ปีอยู่ใน data/full/index.js)
  const totalOf = (code) => EV_BY_C.get(code).length + (FULL_INDEX[code] ? FULL_INDEX[code].n : 0);
  const yearsOf = (code) => EV_BY_C.get(code).map((e) => e.y).concat((FULL_INDEX[code] && FULL_INDEX[code].y) || []);

  function baseEvents() {
    let ids = null;
    if (state.journey === 'mine') ids = state.mine;
    else if (state.journey === 'shared') ids = state.shared;
    else if (currentPreset()) ids = currentPreset().ids;
    else if (currentCountry()) {
      const code = currentCountry().code;
      return FULL[code] ? fullList(code) : EV_BY_C.get(code);
    }
    if (!ids) return state.q ? searchPool() : EVENTS;
    return ids.map((id) => BY_ID.get(id)).filter(Boolean).sort(byYear);
  }
  // ค้นหา: เส้นเวลาโลกรวมกับรายการละเอียดของทุกประเทศที่โหลดแล้ว
  const searchPool = () => EVENTS.concat(...Object.keys(FULL).map((c) => FULL[c].items)).sort(byYear);
  const hit = (e, q) => q.split(/\s+/).every((w) => HAY.get(e.id).includes(w));

  function matches(e, skip) {
    if (skip !== 'era' && state.eras.size && !state.eras.has(eraOf(e.y).id)) return false;
    if (skip !== 'region' && state.regions.size && !state.regions.has(e.region)) return false;
    if (skip !== 'theme' && state.themes.size && !e.themes.some((t) => state.themes.has(t))) return false;
    if (skip !== 'kind' && state.kinds.size && !state.kinds.has(kindOf(e))) return false;
    return !state.q || hit(e, state.q);
  }
  const visibleEvents = () => baseEvents().filter((e) => matches(e));
  const facetCount = () => state.eras.size + state.regions.size + state.themes.size + state.kinds.size;
  const clearFacets = () => ['eras', 'regions', 'themes', 'kinds'].forEach((k) => state[k].clear());

  /* ---------- render: เมนูหลัก ---------- */
  const firstStory = D.journeys[0].id;
  function currentTab() {
    if (state.view !== 'list') return state.view;
    if (state.journey === 'mine' || state.journey === 'shared') return 'mine';
    if (currentCountry()) return 'countries';
    return currentPreset() ? 'stories' : 'world';
  }
  function renderNav() {
    const tab = currentTab();
    const item = (id, label, href, extra) =>
      `<a class="nav-item" href="${href}" data-action="tab" data-id="${id}" ${tab === id ? 'aria-current="page"' : ''}>${label}${extra || ''}</a>`;
    el.nav.innerHTML =
      item('countries', 'ประเทศ', '#') +
      item('world', 'เส้นเวลา<span class="wide">โลก</span>', '#v=world') +
      item('stories', 'เรื่องเล่า', '#j=' + firstStory) +
      item('map', 'แผนที่', '#v=map') +
      item('mine', 'ที่เก็บไว้', '#j=mine', `<span class="nav-n">${state.mine.length || ''}</span>`);
  }

  /* ---------- render: คอลัมน์ซ้าย = สารบัญของหน้า แล้วตามด้วยตัวกรอง ---------- */
  function jumpGroup(title, rows) {
    return `<nav class="s-group s-jumps" aria-label="${title}"><h2>${title}</h2>${rows.map((r) =>
      `<button type="button" class="s-row" data-action="jump" data-id="${r.id}"><span>${esc(r.name)}</span><span class="n">${num(r.n)}</span></button>`).join('')}</nav>`;
  }
  function facetGroup(key, title, entries, countFn) {
    const set = state[key];
    const rows = entries.map(([k, label]) => [k, label, countFn(k)]).filter(([k, , n]) => n || set.has(k));
    if (rows.length < 2 && !set.size) return '';
    return `<div class="s-group" role="group" aria-label="${title}"><h2>${title}</h2>${rows.map(([k, label, n]) =>
      `<button type="button" class="s-row s-check" role="checkbox" aria-checked="${set.has(k)}" data-action="facet" data-key="${key}" data-id="${k}">
        <span class="s-box" aria-hidden="true"></span><span>${esc(label)}</span><span class="n">${num(n)}</span></button>`).join('')}</div>`;
  }
  const tally = (items, keyFn) => {
    const m = new Map();
    items.forEach((e) => [].concat(keyFn(e)).forEach((k) => m.set(k, (m.get(k) || 0) + 1)));
    return m;
  };

  // กลุ่มของเส้นเวลา: ยุคของประเทศนั้นเอง (ถ้ามีเนื้อหาละเอียด) หรือยุคสากล 5 ยุค
  function groupsOf(items) {
    const F = countryFull();
    const defs = F && F.periods.length
      ? F.periods.map((p) => { const it = BY_ID.get(p.item); return { id: p.id, name: p.name, range: it ? primaryYear(it) : '' }; })
      : D.eras.map((x) => ({ id: x.id, name: x.name, range: eraRange(x) }));
    const key = F && F.periods.length ? (e) => periodOf(e, F) : (e) => eraOf(e.y).id;
    const by = new Map(defs.map((d) => [d.id, []]));
    items.forEach((e) => by.get(key(e)).push(e));
    return defs.map((d) => Object.assign(d, { items: by.get(d.id) })).filter((d) => d.items.length);
  }
  function eraRange(x) {
    if (state.cal === 'ce') return x.range;
    if (x.from < -9999) return 'ก่อน พ.ศ. ' + (x.to + 544);
    return 'พ.ศ. ' + (x.from + 543) + '–' + (x.to > 9999 ? 'ปัจจุบัน' : x.to + 543);
  }

  const filterable = () => !currentPreset() && !((state.journey === 'mine' || state.journey === 'shared') && baseEvents().length < 12 && !facetCount());
  function renderSide(groups, total) {
    let html = '';
    if (state.view === 'countries') {
      const cs = filteredCountries();
      const rows = REGION_IDS.map((r) => ({ id: r, name: D.regions[r], n: cs.filter((c) => c.r === r).length })).filter((r) => r.n);
      if (rows.length) html = jumpGroup('ภูมิภาค', rows);
    } else if (state.view === 'list' && baseEvents().length) {
      if (currentPreset()) {
        html += `<nav class="s-group" aria-label="เรื่องเล่า"><h2>เรื่องเล่า</h2>${D.journeys.map((j) =>
          `<a class="s-row" href="#j=${j.id}" data-action="journey" data-id="${j.id}" ${j.id === state.journey ? 'aria-current="page"' : ''}><span>${esc(j.name)}</span><span class="n">${j.ids.length}</span></a>`).join('')}</nav>`;
      }
      if (groups.length) html += jumpGroup('ยุค', groups.map((g) => ({ id: g.id, name: g.name, n: g.items.length })));
      if (filterable()) {
        const base = baseEvents();
        const F = countryFull();
        if (F) {
          const kc = tally(base.filter((e) => matches(e, 'kind')), kindOf);
          html += facetGroup('kinds', 'ประเภท', KIND_ORDER.map((k) => [k, KIND_LABEL[k]]), (k) => kc.get(k) || 0);
        }
        if (!currentCountry()) {
          const rc = tally(base.filter((e) => matches(e, 'region')), (e) => e.region);
          html += facetGroup('regions', 'ภูมิภาค', Object.entries(D.regions), (k) => rc.get(k) || 0);
        }
        if (!F) {
          const tc = tally(base.filter((e) => matches(e, 'theme')), (e) => e.themes);
          html += facetGroup('themes', 'หัวข้อ', Object.entries(D.themes), (k) => tc.get(k) || 0);
        }
      }
    }
    el.side.innerHTML = `<div class="side-head"><h2>ตัวกรอง</h2><button type="button" class="btn" data-action="toggle-filters">ปิด</button></div>
      <div class="side-body">${html}</div>
      <div class="side-foot"><button type="button" class="btn" data-action="clear-facets" ${facetCount() ? '' : 'disabled'}>ล้างตัวกรอง</button><button type="button" class="btn btn-primary" data-action="toggle-filters">ดู ${num(total)} รายการ</button></div>`;
  }

  /* ---------- render: หน้าแรก ดัชนีประเทศ แต่ละแถวมีแถบแสดงว่ามีเรื่องราวในช่วงเวลาใดบ้าง ---------- */
  // แกนเวลาแบบแบ่งช่วง: ให้พื้นที่กับช่วงที่มีบันทึกหนาแน่นมากกว่า
  const AXIS = [[-3000, 0], [1, 24], [1000, 42], [1500, 58], [1800, 76], [1900, 88], [2030, 100]];
  function axisPos(y) {
    if (y <= AXIS[0][0]) return 0;
    for (let i = 1; i < AXIS.length; i++) {
      const [a, pa] = AXIS[i - 1], [b, pb] = AXIS[i];
      if (y <= b) return pa + ((y - a) / (b - a)) * (pb - pa);
    }
    return 100;
  }
  const BINS = 100;
  function stripOf(years, cls) {
    const bins = new Array(BINS).fill(0);
    years.forEach((y) => { bins[Math.min(BINS - 1, Math.floor(axisPos(y) * BINS / 100))]++; });
    const bars = bins.map((n, i) => { if (!n) return ''; const h = n > 15 ? 20 : n > 5 ? 15 : n > 1 ? 11 : 7; return `<rect x="${i * 10 + 1}" y="${20 - h}" width="8" height="${h}"/>`; }).join('');
    return `<svg class="strip ${cls || ''}" viewBox="0 0 1000 20" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>`;
  }
  const axisYear = (p) => {
    for (let i = 1; i < AXIS.length; i++) {
      const [a, pa] = AXIS[i - 1], [b, pb] = AXIS[i];
      if (p <= pb) return a + ((p - pa) / (pb - pa)) * (b - a);
    }
    return AXIS[AXIS.length - 1][0];
  };
  const axisText = (y) => (y < 0 ? (state.cal === 'ce' ? num(-y) + ' ปีก่อน ค.ศ.' : num(-y - 543) + ' ปีก่อน พ.ศ.') : (y === 1 ? (state.cal === 'ce' ? 'ค.ศ. ' : 'พ.ศ. ') : '') + (state.cal === 'ce' ? y : y + 543));
  function renderCountries() {
    const last = state.last;
    const stories = D.journeys.map((j) => {
      const ev = j.ids.map((id) => BY_ID.get(id)).filter(Boolean);
      const pic = STORY_IMG[j.id] || j.ids[0];
      return `<li class="story" ${tone(STORY_TONES[j.id] || TONES.glb)}>${thumb(pic, 500, 'story-img')}${credit(pic, 'story-credit')}<a class="story-link" href="#j=${j.id}" data-action="journey" data-id="${j.id}">${esc(j.name)}</a><span class="story-desc">${esc(j.desc)}</span>${stripOf(ev.map((e) => e.y), 'on-tone')}<small>${ev.length} เหตุการณ์</small></li>`;
    }).join('');
    let html = `<header class="intro"><h1>อยากอ่านประวัติศาสตร์เรื่องไหน</h1>
      <p class="intro-sub">เริ่มจากเรื่องเล่าสั้น ๆ หรือเลือกจาก ${COUNTRIES.length} ประเทศด้านล่าง</p></header>
      ${last ? `<a class="resume" href="#${esc(last.hash)}" data-action="resume"><span>อ่านต่อจากครั้งก่อน</span><b>${esc(last.title)}</b><small>${esc(last.page)}</small>${icon.right}</a>` : ''}
      <section class="stories" aria-label="เรื่องเล่า"><h2>เรื่องเล่า</h2><ul>${stories}</ul></section>
      <div class="ct-intro"><h2>เลือกจากประเทศ</h2><p>แถบในแต่ละแถวคือช่วงเวลาที่มีเรื่องให้อ่าน ยิ่งสูงยิ่งมีมาก</p></div>${filterBarHTML()}<div id="ct-body"></div>`;
    el.list.innerHTML = html + '<footer class="foot"><a href="credits.html">เครดิตและสัญญาอนุญาตของภาพ วิดีโอ และแผนที่</a></footer>';
    renderTable();
  }

  /* ----- ค้นหาและกรองประเทศ: เห็นผลทันที ใช้ร่วมกันได้ทุกตัว และจำไว้ใน URL ----- */
  function filterBarHTML() {
    const f = state.cf;
    const sel = (key, label, first, opts) => `<select data-cf="${key}" aria-label="${label}"><option value="">${first}</option>${opts.map(([v, t]) => `<option value="${v}" ${f[key] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    return `<div class="cf" role="search" aria-label="ค้นหาและกรองประเทศ">
      <label class="cf-q"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="M13 13l4 4"/></svg><input id="cfq" type="search" autocomplete="off" placeholder="ชื่อประเทศหรือเมืองหลวง" aria-label="ค้นหาประเทศจากชื่อหรือเมืองหลวง" value="${esc(f.q)}"></label>
      ${sel('r', 'ภูมิภาค', 'ทุกภูมิภาค', REGION_IDS.map((r) => [r, D.regions[r]]))}
      ${sel('era', 'ช่วงเวลาที่มีเรื่องให้อ่าน', 'ทุกช่วงเวลา', D.eras.map((x) => [x.id, x.name + ' (' + eraRange(x) + ')']))}
      ${sel('t', 'หัวข้อ', 'ทุกหัวข้อ', Object.entries(D.themes))}
      ${sel('s', 'เรียงลำดับ', 'เรียงตามชื่อ', [['n', 'เรื่องมากไปน้อย']])}
      <span class="cf-n" id="cfn" role="status"></span><button type="button" class="link-btn" id="cfx" data-action="cf-clear">ล้าง</button></div>`;
  }
  const NO_CF = () => ({ q: '', r: '', era: '', t: '', s: '' });
  const countryText = (c) => [c.th, c.en, c.cap ? c.cap[0] : '', AKA[c.code] || ''].join(' ').toLowerCase();
  function filteredCountries() {
    const f = state.cf, q = f.q.trim().toLowerCase(), era = ERA_BY_ID.get(f.era);
    return COUNTRIES.filter((c) => (!q || c.code.toLowerCase() === q || q.split(/\s+/).every((w) => countryText(c).includes(w))) &&
      (!f.r || c.r === f.r) &&
      (!era || yearsOf(c.code).some((y) => y >= era.from && y <= era.to)) &&
      (!f.t || EV_BY_C.get(c.code).some((e) => e.themes.includes(f.t)) || ((FULL_INDEX[c.code] || {}).t || []).includes(f.t)));
  }
  function renderTable() {
    const body = $('#ct-body'); if (!body) return;
    const all = filteredCountries(), f = state.cf;
    const axis = AXIS.slice(0, -1).map(([y, p]) => `<span style="left:${p}%">${axisText(y)}</span>`).join('');
    // เรียงตามจำนวน: เทียบกันทั้งโลกในรายการเดียว / เรียงตามชื่อ: แยกตามภูมิภาค
    const groups = f.s === 'n'
      ? [['', f.r ? D.regions[f.r] : 'ทุกภูมิภาค', TONES[f.r] || TONES.glb, all.slice().sort((a, b) => totalOf(b.code) - totalOf(a.code) || a.th.localeCompare(b.th, 'th'))]]
      : REGION_IDS.map((r) => [r, D.regions[r], TONES[r], all.filter((c) => c.r === r).sort((a, b) => a.th.localeCompare(b.th, 'th'))]);
    let html = '';
    groups.filter((g) => g[3].length).forEach(([r, name, col, cs]) => {
      html += `<section class="ct" ${r ? `data-group="${r}"` : ''} ${tone(col)}><div class="ct-head ct-grid"><h2>${name}</h2><span class="ct-cap">เมืองหลวง</span><span class="ct-axis" aria-hidden="true">${axis}</span><span class="ct-n">รายการ</span></div>
        <ul>${cs.map((c) => `<li class="ct-li" ${tone(TONES[c.r])}><a class="ct-row ct-grid" href="#j=c:${c.code}" data-action="country" data-id="${c.code}">
          <span class="ct-name">${esc(c.th)}<small>${esc(c.en)}</small></span><span class="ct-cap">${esc(c.cap ? c.cap[0] : '')}</span>${stripOf(yearsOf(c.code))}<span class="ct-n">${num(totalOf(c.code))}</span></a></li>`).join('')}</ul></section>`;
    });
    body.innerHTML = html || '<div class="empty"><h2>ไม่พบประเทศที่ตรงกับที่เลือก</h2><p>ลองพิมพ์ชื่อสั้นลง หรือลดตัวกรอง</p><div class="intro-actions"><button type="button" class="btn btn-primary" data-action="cf-clear">ล้างการค้นหาและตัวกรอง</button></div></div>';
    $('#cfn').textContent = num(all.length) + ' ประเทศ';
    $('#cfx').classList.toggle('is-off', !Object.values(f).some(Boolean));
  }
  // เปลี่ยนตัวกรอง: วาดเฉพาะตารางกับสารบัญ ช่องพิมพ์จึงไม่หลุดโฟกัส และเลื่อนกลับไปต้นตารางถ้าเลื่อนเลยไปแล้ว
  function applyCF() {
    renderTable(); renderSide([], 0); writeHash();
    const intro = el.list.querySelector('.ct-intro'), end = intro.offsetTop + intro.offsetHeight;
    if (getScroll() > end) setScroll(end);
    spy();
  }

  /* ---------- render: เส้นเวลา ---------- */
  function scopeText() {
    const parts = [];
    state.eras.forEach((id) => parts.push(ERA_BY_ID.get(id).name));
    state.regions.forEach((id) => parts.push(D.regions[id]));
    state.kinds.forEach((id) => parts.push(KIND_LABEL[id]));
    state.themes.forEach((id) => parts.push(D.themes[id]));
    return parts.join(', ');
  }
  // แถบติดด้านบน: จอกว้างบอกจำนวนกับตัวกรองที่ใช้อยู่ จอเล็กเพิ่มเมนูข้ามไปยุคและปุ่มตัวกรอง (คอลัมน์ซ้ายถูกซ่อน)
  function barHTML(label, opts, info, filterable) {
    const fc = facetCount(), p = currentPreset();
    // เรื่องเล่าสั้นพอที่ไม่ต้องข้ามยุค จอเล็กจึงใช้ช่องนี้สลับเรื่องแทน
    const pick = p && state.view === 'list'
      ? `<select class="bar-jump" data-story aria-label="เลือกเรื่องเล่า">${D.journeys.map((j) => `<option value="${j.id}" ${j.id === p.id ? 'selected' : ''}>${esc(j.name)}</option>`).join('')}</select>`
      : `<select class="bar-jump" data-jump aria-label="${label}"><option value="">${label}</option>${opts.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select>`;
    return `<div class="bar${info ? '' : ' bar-min'}">${pick}
      ${info}${filterable ? `<button type="button" class="btn filter-toggle" data-action="toggle-filters">ตัวกรอง${fc ? ' (' + fc + ')' : ''}</button>` : ''}</div>`;
  }

  // แถบเวลาภาพรวมของหน้า กดตรงไหนก็ไปที่เหตุการณ์ใกล้ปีนั้น (คีย์บอร์ดใช้สารบัญซ้ายแทน)
  function overview(base) {
    if (base.length < 4 || state.q) return '';
    const axis = AXIS.slice(0, -1).map(([y, p]) => `<span style="left:${p}%">${axisText(y)}</span>`).join('');
    return `<div class="over" data-action="over" title="กดเพื่อไปที่ช่วงเวลานั้น" aria-hidden="true">${stripOf(base.map((e) => e.y), 'on-tone')}<div class="ct-axis">${axis}</div></div>`;
  }
  // จบรายการแล้วมีทางไปต่อเสมอ: ประเทศที่มีเหตุการณ์ร่วมกันมากที่สุด หรือเรื่องเล่าถัดไป
  function onward() {
    const cc = currentCountry(), p = currentPreset();
    let links = [];
    if (cc) {
      const m = new Map();
      EV_BY_C.get(cc.code).forEach((e) => e.countries.forEach((c) => { if (c !== cc.code) m.set(c, (m.get(c) || 0) + 1); }));
      const near = COUNTRIES.filter((c) => c.r === cc.r && c.code !== cc.code && !m.has(c.code)).sort((a, b) => totalOf(b.code) - totalOf(a.code)).map((c) => [c.code, 0]);
      links = [...m.entries()].sort((a, b) => b[1] - a[1]).concat(near).slice(0, 3).map(([c, n]) =>
        `<li><a class="on-card" ${tone(TONES[C_BY.get(c).r])} href="#j=c:${c}" data-action="country" data-id="${c}"><b>${esc(cName(c))}</b><small>${n ? 'มีเหตุการณ์ร่วมกัน ' + n + ' เรื่อง' : 'อยู่ใน' + D.regions[cc.r] + 'เหมือนกัน'}</small></a></li>`);
    } else if (p) {
      const i = D.journeys.indexOf(p);
      links = [1, 2, 3].map((k) => D.journeys[(i + k) % D.journeys.length]).map((j) =>
        `<li><a class="on-card" ${tone(STORY_TONES[j.id] || TONES.glb)} href="#j=${j.id}" data-action="journey" data-id="${j.id}"><b>${esc(j.name)}</b><small>${j.ids.length} เหตุการณ์</small></a></li>`);
    }
    return links.length ? `<nav class="onward" aria-label="อ่านต่อ"><h2>อ่านต่อ</h2><ul>${links.join('')}</ul></nav>` : '';
  }

  function introHTML(base, items) {
    const cc = currentCountry(), p = currentPreset();
    const allSaved = base.length > 0 && base.every((e) => state.mine.includes(e.id));
    // เก็บทั้งชุดเฉพาะชุดที่ไม่ใหญ่เกินจะแชร์เป็นลิงก์
    const saveAll = base.length && base.length <= 60 ? `<button type="button" class="btn" data-action="save-all" ${allSaved ? 'disabled' : ''}>${allSaved ? 'เก็บครบแล้ว' : 'เก็บทั้งหมดไว้อ่าน'}</button>` : '';
    const head = (h1, sub, actions, crumb) => `<header class="intro band">${crumb || ''}<h1>${h1}</h1><p class="intro-sub">${sub}</p>${actions ? `<div class="intro-actions">${actions}</div>` : ''}${overview(base)}</header>`;
    if (cc) {
      return head('ประวัติศาสตร์' + esc(cc.th), `${esc(cc.en)}${cc.cap ? ', เมืองหลวง ' + esc(cc.cap[0]) : ''}`,
        `<button type="button" class="btn" data-action="open-map" data-id="${cc.code}">ดูบนแผนที่</button>${saveAll}`,
        `<nav class="crumb" aria-label="ตำแหน่งของหน้า"><a href="#" data-action="tab" data-id="countries">ประเทศ</a><span aria-hidden="true">/</span><a href="#" data-action="region" data-id="${cc.r}">${D.regions[cc.r]}</a></nav>`);
    }
    if (p) {
      return head(esc(p.name), esc(p.desc), saveAll);
    }
    if (state.journey === 'mine') return head('เรื่องที่เก็บไว้', 'เรียงตามเวลาให้แล้ว อ่านต่อกันได้เลย หรือส่งทั้งชุดให้คนอื่นอ่าน', `<button type="button" class="btn" data-action="share">คัดลอกลิงก์ไปแชร์</button><span class="share-status" role="status">${esc(state.shareMsg)}</span>`);
    if (state.journey === 'shared') return head('เรื่องที่มีคนส่งให้คุณ', 'เรียงตามเวลา เก็บไว้อ่านทีหลังได้', '<button type="button" class="btn" data-action="adopt">เก็บทั้งชุดไว้อ่าน</button>');
    if (state.q) return head('ผลการค้นหา “' + esc(state.q) + '”', 'จากเส้นเวลาโลกและเนื้อหาละเอียดรายประเทศ', '<button type="button" class="btn" data-action="tab" data-id="world">ล้างคำค้น</button>');
    return head('เส้นเวลาโลก', 'เหตุการณ์จากทุกประเทศ เรียงตามเวลา');
  }

  function emptyHTML() {
    const block = (h, p, btn) => `<div class="empty"><h1>${h}</h1><p>${p}</p><div class="intro-actions">${btn}</div></div>`;
    const toCountries = '<button type="button" class="btn btn-primary" data-action="tab" data-id="countries">เลือกประเทศ</button>';
    if (state.journey === 'mine') {
      // ชวนเก็บเรื่องแรกจากตรงนี้เลย: เรื่องเปิดของเรื่องเล่าแต่ละเรื่อง
      const picks = [...new Set(D.journeys.map((x) => x.ids.find((id) => BY_ID.has(id))))].map((id) => BY_ID.get(id)).sort(byYear);
      return `<header class="intro"><h1>ยังไม่มีเรื่องที่เก็บไว้</h1><p class="intro-sub">กดที่คั่นหนังสือท้ายแถวเพื่อเก็บเรื่องที่สนใจ เรื่องจะมาเรียงตามเวลาที่หน้านี้ ลองเก็บเรื่องแรกได้เลย</p></header>
        <section class="picks"><ol class="tl">${picks.map((e) => itemHTML(e, 'open-event')).join('')}</ol></section>
        <div class="empty"><div class="intro-actions">${toCountries}</div></div>`;
    }
    if (state.q) return block('ไม่พบ “' + esc(state.q) + '”', 'ลองคำที่สั้นลง ชื่อภาษาอังกฤษ หรือเลขปี', toCountries);
    return block('ยังไม่มีเหตุการณ์ในหน้านี้', 'เลือกประเทศอื่นเพื่ออ่านต่อ', toCountries);
  }

  function placeText(e) {
    const c = e.countries;
    if (!c.length) return D.regions[e.region];
    return c.length <= 2 ? c.map(cName).join(', ') : cName(c[0]) + ' และอีก ' + (c.length - 1) + ' ประเทศ';
  }
  function metaParts(e) {
    const r = e.ruler;
    if (r) return [r.sel ? r.state : r.state + (r.office ? ' คนที่ ' : ' องค์ที่ ') + r.n, reignYears(e)].filter(Boolean);
    const what = e.kind ? KIND_LABEL[e.kind] : D.themes[e.themes[0]];
    const cc = currentCountry();
    // ในหน้าประเทศ บอกชื่อประเทศเฉพาะเรื่องที่มีประเทศอื่นเป็นเจ้าของเรื่อง
    if (cc) return e.countries[0] === cc.code ? [what] : [cName(e.countries[0]), what];
    return [placeText(e), what];
  }
  // คอลัมน์ปี: ตัวเลขบรรทัดแรก หน่วยบรรทัดสอง ทุกแถวจึงเริ่มที่ขอบเดียวกันและไม่ตัดคำกลางปี
  function yearCell(e) {
    const be = state.cal === 'be';
    const v = be ? (e.y > 0 ? e.y + 543 : 544 + e.y) : e.y;
    const n = v > 0 ? String(v) : num(be ? 1 - v : -v);
    const approx = e.approx || /^ราว/.test(e.label || '');
    return `<span class="ev-year"><b>${n}</b><small>${(v > 0 ? '' : 'ปีก่อน ') + (be ? 'พ.ศ.' : 'ค.ศ.')}</small>${approx ? '<small>โดยประมาณ</small>' : ''}</span>`;
  }
  const markBtn = (e, saved) => `<button type="button" class="mark" data-action="mark" data-id="${e.id}" aria-pressed="${saved}" aria-label="${saved ? 'เอาออกจากที่เก็บไว้' : 'เก็บไว้อ่าน'}: ${esc(e.title)}" title="${saved ? 'เอาออก' : 'เก็บไว้อ่าน'}">${icon.mark}</button>`;
  function itemHTML(e, action) {
    return `<li class="row" ${tone(TONES[e.region] || TONES.glb)}><button type="button" class="ev" data-action="${action || 'select'}" data-id="${e.id}" ${state.sel === e.id ? 'aria-current="true"' : ''}>
      ${yearCell(e)}<span class="ev-rail" aria-hidden="true"></span>
      <span class="ev-title">${esc(e.title)}</span>
      <span class="ev-sum">${esc(e.summary)}</span>
      <span class="ev-meta">${metaParts(e).map((x) => `<span>${esc(x)}</span>`).join('')}</span>${thumb(e.id, 250, 'ev-img')}</button>${credit(e.id, 'ev-credit', 'tabindex="-1"')}${markBtn(e, state.mine.includes(e.id))}</li>`;
  }

  function renderList(items, groups) {
    const base = baseEvents();
    if (!base.length || (state.q && !items.length && !facetCount())) { el.list.innerHTML = emptyHTML(); return; }
    const fc = facetCount();
    let html = introHTML(base, items) + barHTML('ไปที่ยุค', groups.map((g) => [g.id, g.name + ' (' + num(g.items.length) + ')']),
      `<span class="bar-count">${num(items.length)} ${countryFull() || state.q ? 'รายการ' : 'เหตุการณ์'}</span><span class="bar-scope">${esc(scopeText())}</span>${fc ? '<button type="button" class="link-btn" data-action="clear-facets">ล้างตัวกรอง</button>' : ''}`, filterable());
    if (!items.length) html += '<p class="none">ไม่มีเหตุการณ์ที่ตรงกับตัวกรองทั้งหมดนี้</p>';
    groups.forEach(({ id, name, range, items: g }) => {
      html += `<section data-group="${id}"><div class="era-head"><h2>${esc(name)}</h2><span>${esc(range)}</span></div><ol class="tl">`;
      g.forEach((e, i) => {
        // บอกระยะห่างเฉพาะช่วงที่เว้นนานพอจะมีความหมาย
        if (i > 0 && yearsBetween(g[i - 1], e) >= 25) html += `<li class="gap" aria-hidden="true"><span class="ev-rail"></span><span>${gapText(g[i - 1], e)}</span></li>`;
        html += itemHTML(e);
      });
      html += '</ol></section>';
    });
    el.list.innerHTML = html + (items.length ? onward() : '');
  }

  /* ---------- render: map (MapLibre: ดาวเทียม/ภูมิประเทศ, 3D, ลูกโลก, พรมแดนตามปี) ---------- */
  // ไลบรารีแผนที่และพรมแดน (ราว 2 MB) โหลดเมื่อเปิดหน้าแผนที่ครั้งแรกเท่านั้น
  const GL = 'https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/5.24.1/maplibre-gl.min';
  const hasGL = () => !!(window.maplibregl && window.HISTORY_BORDERS);
  let mapLibs = null;
  function loadMapLibs() {
    if (!mapLibs) {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = GL + '.css';
      document.head.insertBefore(css, document.querySelector('link[href="assets/styles.css"]'));
      mapLibs = Promise.all([GL + '.js', 'data/borders.js'].map((src) => new Promise((done) => {
        const s = document.createElement('script');
        s.src = src; s.onload = done; s.onerror = done;
        document.head.appendChild(s);
      }))).then(addLocalTiles);
    }
    return mapLibs;
  }
  const H_YEARS = window.HISTORY_YEARS || [];
  // ต้องตรงกับ PAL ในสคริปต์สร้างไฟล์ data/history
  const PAL = ['#d1495b', '#edae49', '#00a6a6', '#3a86ff', '#8f2d56', '#6a994e', '#bc6c25', '#9b5de5', '#f15bb5', '#4ea8de', '#a7c957', '#e76f51'];
  // ภาพแผนที่จาก NASA GIBS: เปิดให้ใช้ได้ทุกงาน ไม่ต้องสมัคร ขอให้ระบุที่มา
  const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/';
  const EMPTY_FC = { type: 'FeatureCollection', features: [] };
  // ภาพแผนที่สำรองที่เว็บเก็บไว้เอง (NASA Blue Marble + ข้อมูลความสูง) ใช้เมื่อโหลดจากเซิร์ฟเวอร์ภายนอกไม่ได้
  // แต่ละชุดรวมเป็นไฟล์ .js ไฟล์เดียว โหลดเมื่อจำเป็นเท่านั้น แล้วส่งให้แผนที่ผ่านโปรโตคอล lamdab://
  const LOCAL = 'lamdab://';
  const packLoads = {};
  function loadPack(kind) {
    if (!packLoads[kind]) {
      packLoads[kind] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'data/tiles-' + kind + '.js';
        s.onload = () => resolve(window.LOCAL_TILES[kind]);
        s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    return packLoads[kind];
  }
  function addLocalTiles() {
    if (!window.maplibregl || !maplibregl.addProtocol) return;
    maplibregl.addProtocol('lamdab', async (params) => {
      const [kind, z, x, y] = params.url.replace('lamdab://', '').split('/');
      const pack = await loadPack(kind);
      const b64 = pack[z + '/' + x + '/' + y];
      if (!b64) throw new Error('no tile');
      const bin = atob(b64), buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      return { data: buf.buffer };
    });
  }
  const LMAP = {
    stage: null, el: null, map: null, ready: false, fallback: false, okTiles: false, errors: 0, demErrors: 0, focus: '',
    layer: stored.layer === 'terrain' ? 'terrain' : 'sat', is3d: false, globe: stored.globe !== false,
    yearIdx: H_YEARS.length, loading: null, playing: null, labelMarkers: [], capMarkers: [],
    tip: null, pop: null, hoverId: null, hoverSrc: null
  };
  const histMode = () => LMAP.yearIdx < H_YEARS.length;
  const curYear = () => (histMode() ? H_YEARS[LMAP.yearIdx] : null);

  function yearText(y, cal) {
    const fake = { y, label: y < 0 ? num(-y) + ' ปีก่อน ค.ศ.' : 'ค.ศ. ' + y };
    return (cal || state.cal) === 'ce' ? fake.label : beLabel(fake);
  }

  let MODERN = null;
  const BBOX = new Map();
  function modernData() {
    if (!MODERN) MODERN = { type: 'FeatureCollection', features: window.HISTORY_BORDERS.features.map((f) => ({ type: 'Feature', properties: { code: f.id, col: TONES[(C_BY.get(f.id) || {}).r] || TONES.glb }, geometry: f.geometry })) };
    return MODERN;
  }
  function bboxOf(geom) {
    const a = [Infinity, Infinity, -Infinity, -Infinity];
    const walk = (c) => {
      if (typeof c[0] === 'number') { a[0] = Math.min(a[0], c[0]); a[1] = Math.min(a[1], c[1]); a[2] = Math.max(a[2], c[0]); a[3] = Math.max(a[3], c[1]); }
      else c.forEach(walk);
    };
    walk(geom.coordinates);
    return [[a[0], a[1]], [a[2], a[3]]];
  }
  function countryBox(code) {
    if (!BBOX.has(code)) {
      const f = window.HISTORY_BORDERS.features.find((x) => x.id === code);
      BBOX.set(code, f ? bboxOf(f.geometry) : null);
    }
    return BBOX.get(code);
  }


  function buildStyle() {
    const a = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
    const attrGibs = 'Imagery: ' + a('https://www.earthdata.nasa.gov/gibs', 'NASA GIBS / ESDIS');
    return {
      version: 8,
      sources: {
        sat: { type: 'raster', tiles: [GIBS + 'BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg'], tileSize: 256, maxzoom: 8, attribution: attrGibs + ' (Blue Marble)' },
        terrain: { type: 'raster', tiles: [GIBS + 'ASTER_GDEM_Color_Shaded_Relief/default/GoogleMapsCompatible_Level12/{z}/{y}/{x}.jpeg'], tileSize: 256, maxzoom: 12, attribution: attrGibs + ' (ASTER GDEM, product of METI and NASA)' },
        ref: { type: 'raster', tiles: [GIBS + 'Reference_Labels/default/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png'], tileSize: 256, maxzoom: 9, attribution: 'Labels: &copy; ' + a('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors') },
        dem: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: 'Elevation: ' + a('https://github.com/tilezen/joerd/blob/master/docs/attribution.md', 'Mapzen Terrain Tiles') },
        satL: { type: 'raster', tiles: [LOCAL + 'sat/{z}/{x}/{y}'], tileSize: 512, maxzoom: 3, attribution: 'Imagery: NASA Blue Marble' },
        terL: { type: 'raster', tiles: [LOCAL + 'ter/{z}/{x}/{y}'], tileSize: 512, maxzoom: 3, attribution: 'Relief: NASA' },
        demL: { type: 'raster-dem', tiles: [LOCAL + 'dem/{z}/{x}/{y}'], encoding: 'terrarium', tileSize: 512, maxzoom: 2 },
        modern: { type: 'geojson', data: modernData(), promoteId: 'code', attribution: 'Borders: Natural Earth' },
        prov: { type: 'geojson', data: EMPTY_FC, attribution: 'Provinces: Natural Earth' },
        hist: { type: 'geojson', data: EMPTY_FC, attribution: 'Historical borders: <a href="https://github.com/aourednik/historical-basemaps" target="_blank" rel="noopener">historical-basemaps</a> (GPL-3.0)' }
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#0c1a24' } },
        { id: 'sat', type: 'raster', source: 'sat', layout: { visibility: LMAP.layer === 'sat' ? 'visible' : 'none' } },
        { id: 'terrain', type: 'raster', source: 'terrain', layout: { visibility: LMAP.layer === 'terrain' ? 'visible' : 'none' } },
        { id: 'satL', type: 'raster', source: 'satL', layout: { visibility: 'none' } },
        { id: 'terL', type: 'raster', source: 'terL', layout: { visibility: 'none' } },
        { id: 'hill', type: 'hillshade', source: 'dem', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.35 } },
        { id: 'hillL', type: 'hillshade', source: 'demL', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.3 } },
        { id: 'modern-fill', type: 'fill', source: 'modern', paint: {
          'fill-color': ['get', 'col'],
          'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.75,
            0.5]
        } },
        { id: 'hist-fill', type: 'fill', source: 'hist', layout: { visibility: 'none' }, paint: {
          'fill-color': ['get', 'col'],
          'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.75, ['==', ['get', 'u'], 1], 0.14, 0.5]
        } },
        { id: 'hist-line', type: 'line', source: 'hist', layout: { visibility: 'none' }, paint: {
          'line-color': '#ffffff', 'line-opacity': 0.85, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 6, 1.4]
        } },
        { id: 'prov-fill', type: 'fill', source: 'prov', minzoom: 3, paint: { 'fill-color': '#ffffff', 'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.22, 0] } },
        { id: 'prov-line', type: 'line', source: 'prov', minzoom: 3, paint: { 'line-color': '#ffffff', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.25, 6, 0.6], 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.3, 8, 1], 'line-dasharray': [3, 2] } },
        { id: 'modern-line', type: 'line', source: 'modern', paint: { 'line-color': '#ffffff', 'line-opacity': 0.75, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 6, 1.2] } },
        { id: 'modern-cur', type: 'line', source: 'modern', filter: ['==', ['get', 'code'], ''], paint: { 'line-color': '#ffffff', 'line-width': 2.6 } },
        { id: 'ref', type: 'raster', source: 'ref' }
      ]
    };
  }

  function setVis(ids, on) {
    const m = LMAP.map;
    ids.forEach((id) => { if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'); });
  }

  /* ----- เมื่อหน้าเว็บโหลดภาพจากภายนอกไม่ได้ (เช่น หน้าพรีวิว): ใช้แผนที่พรมแดนล้วน ----- */
  function enterFallback() {
    if (LMAP.fallback) return;
    if (!LMAP.ready) { LMAP.wantFallback = true; return; }
    const was3d = LMAP.is3d;
    if (was3d) toggle3d(false);
    LMAP.fallback = true;
    setVis(['sat', 'terrain', 'ref', 'hill'], false);
    setLayer(LMAP.layer);
    LMAP.stage.classList.add('is-fallback');
    const note = LMAP.stage.querySelector('#mapnote');
    if (note) note.hidden = false;
    if (was3d) toggle3d(true);
    syncMapButtons();
    syncLabelZoom();
  }

  /* ----- เต็มจอ: Fullscreen API ถ้าเบราว์เซอร์อนุญาต ไม่งั้นขยายเต็มหน้าต่างแทน ----- */
  const isFull = () => !!LMAP.stage && (document.fullscreenElement === LMAP.stage || LMAP.stage.classList.contains('is-full'));
  function syncFull() {
    if (!LMAP.stage) return;
    const full = isFull();
    document.body.classList.toggle('map-full', LMAP.stage.classList.contains('is-full'));
    const b = LMAP.stage.querySelector('[data-action="map-full"]');
    b.innerHTML = full ? icon.shrink : icon.expand;
    b.setAttribute('aria-label', full ? 'ออกจากโหมดเต็มจอ' : 'ขยายแผนที่เต็มจอ');
    b.title = (full ? 'ออกจากโหมดเต็มจอ' : 'ขยายเต็มจอ') + ' (F)';
    setTimeout(() => LMAP.map && LMAP.map.resize(), 80);
  }
  function enterFull() {
    const st = LMAP.stage;
    const pseudo = () => { st.classList.add('is-full'); syncFull(); };
    if (st.requestFullscreen) st.requestFullscreen().then(syncFull).catch(pseudo);
    else pseudo();
  }
  function exitFull() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (LMAP.stage) LMAP.stage.classList.remove('is-full');
    syncFull();
  }
  const toggleFull = () => (isFull() ? exitFull() : enterFull());
  document.addEventListener('fullscreenchange', syncFull);

  function syncMapButtons() {
    const st = LMAP.stage; if (!st) return;
    st.querySelectorAll('[data-action="map-layer"]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.id === LMAP.layer));
    });
    const b3 = st.querySelector('[data-action="map-3d"]');
    b3.setAttribute('aria-pressed', String(LMAP.is3d));
    b3.title = 'ภูมิประเทศ 3D';
    st.querySelector('[data-action="map-globe"]').setAttribute('aria-pressed', String(LMAP.globe));
  }

  function setLayer(id) {
    LMAP.layer = id; writeStore();
    if (LMAP.ready) {
      const local = LMAP.fallback;
      setVis(['sat'], !local && id === 'sat'); setVis(['terrain'], !local && id === 'terrain');
      setVis(['satL'], local && id === 'sat'); setVis(['terL'], local && id === 'terrain');
    }
    syncMapButtons();
  }

  function toggle3d(force) {
    const m = LMAP.map; if (!LMAP.ready) return;
    LMAP.is3d = typeof force === 'boolean' ? force : !LMAP.is3d;
    if (LMAP.is3d) {
      // ข้อมูลความสูงสำรองหยาบกว่า จึงยกให้สูงขึ้นเพื่อให้เห็นภูเขาชัด
      m.setTerrain({ source: LMAP.fallback ? 'demL' : 'dem', exaggeration: LMAP.fallback ? 12 : 1.6 });
      setVis([LMAP.fallback ? 'hillL' : 'hill'], true);
      m.easeTo({ pitch: 62, zoom: Math.max(m.getZoom(), 5), duration: 1200 });
    } else {
      m.setTerrain(null);
      setVis(['hill', 'hillL'], false);
      m.easeTo({ pitch: 0, bearing: 0, duration: 800 });
    }
    syncMapButtons();
  }

  function toggleGlobe() {
    LMAP.globe = !LMAP.globe; writeStore();
    try { LMAP.map.setProjection({ type: LMAP.globe ? 'globe' : 'mercator' }); } catch (_) { /* รุ่นเก่า */ }
    LMAP.map.setRenderWorldCopies(LMAP.globe);
    syncMapButtons();
  }

  /* ----- ชื่อบนแผนที่: ชื่อดินแดนตามปี และเมืองหลวง ใช้ HTML จึงแสดงภาษาไทยได้ ----- */
  function makeLabel(text, cls, mz) {
    const el = document.createElement('div');
    el.className = cls; el.textContent = text; el.dataset.mz = mz;
    return el;
  }
  function setHistLabels(d) {
    LMAP.labelMarkers.forEach((mk) => mk.remove());
    LMAP.labelMarkers = [];
    if (!d) return;
    d.labels.filter((l) => l[3] <= 6).sort((a, b) => a[3] - b[3]).slice(0, 350).forEach(([n, x, y, mz, u]) => {
      LMAP.labelMarkers.push(new maplibregl.Marker({ element: makeLabel(n, 'hl' + (u ? ' hl-u' : ''), mz), anchor: 'center', opacityWhenCovered: '0' }).setLngLat([x, y]).addTo(LMAP.map));
    });
    syncLabelZoom();
  }
  function initCaps() {
    LMAP.capMarkers = COUNTRIES.filter((c) => c.cap).map((c) => {
      const el = makeLabel(c.cap[0], 'cap', 0);
      return new maplibregl.Marker({ element: el, anchor: 'left', opacityWhenCovered: '0' }).setLngLat([c.cap[2], c.cap[1]]).addTo(LMAP.map);
    });
  }
  function syncLabelZoom() {
    if (!LMAP.map) return;
    const z = LMAP.map.getZoom() + 1;
    LMAP.labelMarkers.forEach((mk) => { const e = mk.getElement(); e.hidden = +e.dataset.mz > z; });
    const caps = (histMode() || LMAP.fallback) && z >= 4.5;
    LMAP.capMarkers.forEach((mk) => { mk.getElement().hidden = !caps; });
  }

  /* ----- ข้อความเมื่อชี้และคลิก ----- */
  function tipText(code) {
    const c = C_BY.get(code);
    return c ? `${c.th} (${c.en}) · ${num(totalOf(code))} รายการ · เมืองหลวง ${c.cap ? c.cap[0] : '-'}` : code;
  }
  function histTip(p) {
    return `<b>${esc(p.n)}</b>${p.s ? `<br><span>ใต้การปกครองของ ${esc(p.s)}</span>` : ''}`;
  }
  function provText(pp) {
    const c = C_BY.get(pp.c);
    const type = pp.c === 'TH' ? (/^กรุงเทพ/.test(pp.n) ? '' : 'จังหวัด') : (pp.t ? pp.t + ' ' : '');
    return type + pp.n + (c ? ' ประเทศ' + c.th : '');
  }
  function histPopup(p, code, pv) {
    const y = curYear();
    const c = code ? C_BY.get(code) : null;
    const head = histMode()
      ? (p ? `<div class="pop-t">${esc(p.n)}</div>${p.s ? `<div class="pop-s">ใต้การปกครองของ ${esc(p.s)}</div>` : ''}<div class="pop-y">ในปี ${esc(yearText(y))}</div>` : `<div class="pop-t">ไม่มีข้อมูลพรมแดนตรงจุดนี้ในปี ${esc(yearText(y))}</div>`)
      : (c ? `<div class="pop-t">${esc(c.th)}</div><div class="pop-s">${esc(c.en)}, เมืองหลวง ${esc(c.cap ? c.cap[0] : '-')}</div>` : '');
    return `<div class="pop">
      ${head}
      ${pv ? `<div class="pop-p">${histMode() ? 'ปัจจุบันคือ ' : ''}${esc(provText(pv))}</div>` : ''}
      <div class="pop-gap"></div>
      ${c ? `<button type="button" class="btn btn-sm" data-action="country" data-id="${c.code}">ประวัติศาสตร์${esc(c.th)}</button>` : ''}
    </div>`;
  }
  let provLoading = false, provSet = false;
  function ensureProvinces() {
    const m = LMAP.map;
    if (m.getZoom() < 3 || provLoading || provSet) return syncProvLabels();
    const apply = () => { provLoading = false; provSet = true; m.getSource('prov').setData(window.HISTORY_PROVINCES.fc); syncProvLabels(); };
    if (window.HISTORY_PROVINCES) return apply();
    provLoading = true;
    const s = document.createElement('script');
    s.src = 'data/provinces.js';
    s.onload = apply;
    s.onerror = () => { provLoading = false; };
    document.head.appendChild(s);
  }
  const provMarkers = [];
  function syncProvLabels() {
    const m = LMAP.map; const P = window.HISTORY_PROVINCES;
    const z = m.getZoom();
    const want = [];
    if (P && z >= 4.5) {
      const b = m.getBounds();
      const minA = z >= 7 ? 0 : z >= 6 ? 0.15 : z >= 5 ? 0.8 : 3;
      for (const [i, x, y, a] of P.labels) {
        if (a >= minA && b.contains([x, y])) want.push([i, x, y, a]);
      }
      want.sort((p, q) => q[3] - p[3]);
      want.length = Math.min(want.length, 160);
    }
    while (provMarkers.length < want.length) {
      const el = document.createElement('div'); el.className = 'pl';
      provMarkers.push(new maplibregl.Marker({ element: el, anchor: 'center', opacityWhenCovered: '0' }).setLngLat([0, 0]));
    }
    provMarkers.forEach((mk, k) => {
      if (k < want.length) {
        const [i, x, y] = want[k];
        mk.getElement().textContent = P.fc.features[i].properties.n;
        mk.setLngLat([x, y]);
        if (!mk._map) mk.addTo(m);
      } else if (mk._map) mk.remove();
    });
  }

  function wireMapEvents() {
    const m = LMAP.map;
    LMAP.tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'map-tt', offset: 12 });
    const hover = (src, id) => {
      if (LMAP.hoverId !== null && LMAP.hoverSrc) m.setFeatureState({ source: LMAP.hoverSrc, id: LMAP.hoverId }, { hover: false });
      LMAP.hoverId = id; LMAP.hoverSrc = src;
      if (id !== null) m.setFeatureState({ source: src, id }, { hover: true });
    };
    const provAt = (pt) => (m.getZoom() >= 3 && m.getLayer('prov-fill') ? m.queryRenderedFeatures(pt, { layers: ['prov-fill'] })[0] : null);
    m.on('mousemove', (e) => {
      const f = m.queryRenderedFeatures(e.point, { layers: [histMode() ? 'hist-fill' : 'modern-fill'] })[0];
      const pv = provAt(e.point);
      if (LMAP.provHover !== undefined && LMAP.provHover !== null) m.setFeatureState({ source: 'prov', id: LMAP.provHover }, { hover: false });
      LMAP.provHover = pv ? pv.id : null;
      if (pv) m.setFeatureState({ source: 'prov', id: pv.id }, { hover: true });
      if (!f && !pv) { hover(null, null); LMAP.tip.remove(); m.getCanvas().style.cursor = ''; return; }
      m.getCanvas().style.cursor = 'pointer';
      const provLine = pv ? `<br><span>${esc(provText(pv.properties))}</span>` : '';
      if (histMode()) { hover('hist', f ? f.id : null); LMAP.tip.setLngLat(e.lngLat).setHTML((f ? histTip(f.properties) : '') + provLine).addTo(m); }
      else { hover('modern', f ? f.properties.code : null); LMAP.tip.setLngLat(e.lngLat).setHTML((f ? esc(tipText(f.properties.code)) : '') + provLine).addTo(m); }
    });
    m.getCanvas().addEventListener('mouseleave', () => { hover(null, null); LMAP.tip.remove(); });
    m.on('click', (e) => {
      const mod = m.queryRenderedFeatures(e.point, { layers: ['modern-fill'] })[0];
      const h = histMode() ? m.queryRenderedFeatures(e.point, { layers: ['hist-fill'] })[0] : null;
      const pv = provAt(e.point);
      LMAP.tip.remove();
      if (!h && !mod && !pv) return;
      if (LMAP.pop) LMAP.pop.remove();
      LMAP.pop = new maplibregl.Popup({ className: 'map-pop', maxWidth: '300px', offset: 8 })
        .setLngLat(e.lngLat).setHTML(histPopup(h && h.properties, mod && mod.properties.code, pv && pv.properties)).addTo(m);
    });
    // เขตจังหวัดหรือรัฐ: โหลดเมื่อซูมเข้าใกล้ครั้งแรก แล้วแสดงชื่อเฉพาะที่อยู่ในจอ
    m.on('zoomend', ensureProvinces);
    m.on('moveend', syncProvLabels);
    m.on('zoom', syncLabelZoom);
  }

  /* ----- เลือกปี ----- */
  function loadYear(y, cb) {
    const M = window.HISTORY_MAPS || {};
    if (M[y]) return cb(M[y]);
    const s = document.createElement('script');
    s.src = 'data/history/y' + String(y).replace('-', 'm') + '.js';
    s.onload = () => cb((window.HISTORY_MAPS || {})[y] || null);
    s.onerror = () => cb(null);
    document.head.appendChild(s);
  }

  function nearEvents(y) {
    const i = H_YEARS.indexOf(y);
    const gap = Math.max(H_YEARS[i + 1] ? H_YEARS[i + 1] - y : 50, i > 0 ? y - H_YEARS[i - 1] : 50);
    const win = Math.max(20, Math.min(400, gap / 2));
    return EVENTS.filter((e) => Math.abs(e.y - y) <= win).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y)).slice(0, 8);
  }

  function syncTimeUI() {
    const st = LMAP.stage; if (!st) return;
    const range = st.querySelector('#mtrange');
    range.value = LMAP.yearIdx;
    st.querySelectorAll('.mt-ticks span').forEach((t) => { const ty = H_YEARS[+t.dataset.i]; t.textContent = ty == null ? 'ปัจจุบัน' : axisText(ty === -1 ? 1 : ty); });
    const y = curYear();
    st.querySelector('#mtyear').textContent = histMode() ? yearText(y) : 'ปัจจุบัน';
    st.querySelector('#mtsub').textContent = LMAP.loading !== null ? 'กำลังโหลดพรมแดนปีนี้'
      : histMode() ? yearText(y, state.cal === 'ce' ? 'be' : 'ce') + ', บางพรมแดนเป็นค่าประมาณ'
      : 'พรมแดนปัจจุบัน';
    const play = st.querySelector('[data-action="map-play"]');
    play.innerHTML = LMAP.playing ? icon.pause : icon.play;
    play.setAttribute('aria-label', LMAP.playing ? 'หยุดเล่น' : 'เล่นไล่ตามปี');
    // คำอธิบายสี + เหตุการณ์ใกล้ปีนี้
    const d = histMode() ? (window.HISTORY_MAPS || {})[y] : null;
    st.querySelector('#mlegend').innerHTML = histMode()
      ? (d ? '<span class="mt-h">ดินแดนกว้างที่สุด</span>' + d.legend.map(([n, c]) => `<span class="lg"><i style="background:${c}"></i>${esc(n)}</span>`).join('') : '')
      : '<span class="mt-h">ภูมิภาค</span>' + REGION_IDS.map((r) => `<span class="lg"><i style="background:${TONES[r]}"></i>${D.regions[r]}</span>`).join('');
    const near = histMode() ? nearEvents(y) : [];
    st.querySelector('#mnear').innerHTML = near.length
      ? '<span class="mt-h">เหตุการณ์ช่วงนี้</span>' + near.map((e) => `<button type="button" class="mn-link" data-action="map-event" data-id="${e.id}"><b>${esc(e.y < 0 ? num(-e.y) + ' ปีก่อน ค.ศ.' : state.cal === 'ce' ? 'ค.ศ. ' + e.y : 'พ.ศ. ' + (e.y + 543))}</b>${esc(e.title)}</button>`).join('')
      : histMode() ? '<span class="mt-h">ยังไม่มีเหตุการณ์ช่วงนี้</span>'
      : '<span class="mt-hint">คลิกประเทศเพื่ออ่านประวัติศาสตร์ หรือเลื่อนแถบปีเพื่อดูพรมแดนในอดีต</span>';
  }

  function applyYear() {
    syncTimeUI();
    if (!LMAP.ready) return;
    const m = LMAP.map;
    if (LMAP.pop) LMAP.pop.remove();
    LMAP.hoverId = null;
    if (!histMode()) {
      LMAP.loading = null;
      m.getSource('hist').setData(EMPTY_FC);
      setHistLabels(null);
      setVis(['hist-fill', 'hist-line'], false);
      setVis(['modern-line'], true);
      setVis(['ref'], !LMAP.fallback);
      m.setLayoutProperty('modern-fill', 'visibility', 'visible');
      m.setPaintProperty('modern-fill', 'fill-opacity', ['case', ['boolean', ['feature-state', 'hover'], false], 0.75,
        0.5]);
      syncLabelZoom(); syncTimeUI(); writeHash();
      return;
    }
    const idx = LMAP.yearIdx, y = H_YEARS[idx];
    LMAP.loading = y; syncTimeUI();
    loadYear(y, (d) => {
      if (LMAP.yearIdx !== idx) return;
      LMAP.loading = null;
      if (d) {
        m.getSource('hist').setData({ type: 'FeatureCollection', features: d.fc.features.map((f) => ({ type: 'Feature', id: f.id, properties: Object.assign({ col: PAL[f.properties.c] }, f.properties), geometry: f.geometry })) });
        setVis(['hist-fill', 'hist-line'], true);
        setVis(['modern-line', 'ref'], false);
        m.setPaintProperty('modern-fill', 'fill-opacity', 0); // ยังคลิกได้ เพื่อรู้ว่าจุดนั้นคือประเทศอะไรในปัจจุบัน
        setHistLabels(d);
      }
      syncTimeUI(); writeHash();
    });
  }

  function setYearIdx(i) {
    LMAP.yearIdx = Math.max(0, Math.min(H_YEARS.length, i));
    applyYear();
  }
  function stopPlay() {
    if (!LMAP.playing) return false;
    clearInterval(LMAP.playing); LMAP.playing = null; syncTimeUI();
    return true;
  }
  function togglePlay() {
    if (stopPlay()) return;
    if (!histMode() || LMAP.yearIdx >= H_YEARS.length - 1) LMAP.yearIdx = -1;
    LMAP.playing = setInterval(() => {
      if (!LMAP.stage.isConnected || LMAP.yearIdx >= H_YEARS.length - 1) { clearInterval(LMAP.playing); LMAP.playing = null; syncTimeUI(); return; }
      if (LMAP.loading !== null) return; // รอปีก่อนหน้าโหลดเสร็จ
      setYearIdx(LMAP.yearIdx + 1);
    }, 1400);
    setYearIdx(LMAP.yearIdx + 1);
  }

  /* ----- ค้นหาประเทศ เมือง หรือดินแดนในปีที่ดูอยู่ ----- */
  // ชื่อดินแดนไทยในข้อมูลพรมแดนแปลงเป็นภาษาไทยแล้ว: ให้ค้นด้วยชื่ออังกฤษเดิมได้ด้วย
  const HIST_EN = { 'อยุธยา': 'Ayutthaya', 'รัตนโกสินทร์': 'Rattanakosin Kingdom', 'สยาม': 'Siam', 'ไทย': 'Thailand', 'สุโขทัย': 'Sukhothai', 'ล้านนา': 'Lan Na', 'ทวารวดี': 'Dvaravati', 'ละโว้': 'Lavo', 'ละโว้ (ลพบุรี)': 'Lopburi Kingdom', 'ธนบุรี': 'Thonburi Kingdom' };
  function mapSearch(q) {
    q = q.trim().toLowerCase();
    if (!q) return [];
    const out = [];
    COUNTRIES.forEach((c) => { if (c.th.toLowerCase().includes(q) || c.en.toLowerCase().includes(q)) out.push({ t: 'country', id: c.code, label: c.th, sub: c.en + ' · ประเทศ' }); });
    COUNTRIES.forEach((c) => { if (c.cap && c.cap[0].toLowerCase().includes(q)) out.push({ t: 'city', id: c.code, label: c.cap[0], sub: 'เมืองหลวงของ' + c.th }); });
    const d = histMode() ? (window.HISTORY_MAPS || {})[curYear()] : null;
    if (d) {
      const seen = new Set();
      d.fc.features.forEach((f) => {
        const n = f.properties.n;
        if (!seen.has(n) && (n.toLowerCase().includes(q) || (HIST_EN[n] || '').toLowerCase().includes(q))) { seen.add(n); out.push({ t: 'hist', id: String(f.id), label: n, sub: 'ดินแดนในปี ' + yearText(curYear()) }); }
      });
    }
    return out.slice(0, 8);
  }
  function renderSearch() {
    const box = LMAP.stage.querySelector('#msres');
    const q = LMAP.stage.querySelector('#msq').value;
    const res = mapSearch(q);
    box.hidden = !q.trim();
    box.innerHTML = res.length
      ? res.map((r) => `<button type="button" class="ms-opt" data-action="map-pick" data-t="${r.t}" data-id="${esc(r.id)}"><span>${esc(r.label)}</span><small>${esc(r.sub)}</small></button>`).join('')
      : '<div class="ms-empty">ไม่พบประเทศ เมือง หรือดินแดนที่ตรงกับคำค้น</div>';
  }
  function pickResult(t, id) {
    const m = LMAP.map; if (!LMAP.ready) return;
    const input = LMAP.stage.querySelector('#msq');
    LMAP.stage.querySelector('#msres').hidden = true;
    if (t === 'country') {
      const b = countryBox(id); const c = C_BY.get(id);
      input.value = c.th;
      m.setFilter('modern-cur', ['==', ['get', 'code'], id]);
      if (b) m.fitBounds(b, { padding: 60, maxZoom: 6, duration: 1600 });
      else if (c.cap) m.flyTo({ center: [c.cap[2], c.cap[1]], zoom: 6 });
    } else if (t === 'city') {
      const c = C_BY.get(id);
      input.value = c.cap[0];
      m.flyTo({ center: [c.cap[2], c.cap[1]], zoom: 8, duration: 1800 });
      if (LMAP.pop) LMAP.pop.remove();
      LMAP.pop = new maplibregl.Popup({ className: 'map-pop', offset: 8 }).setLngLat([c.cap[2], c.cap[1]])
        .setHTML(`<div class="pop"><div class="pop-t">${esc(c.cap[0])}</div><div class="pop-s">เมืองหลวงของ${esc(c.th)}</div><button type="button" class="btn btn-sm" data-action="country" data-id="${c.code}">ประวัติศาสตร์${esc(c.th)}</button></div>`).addTo(m);
    } else if (t === 'hist') {
      const d = (window.HISTORY_MAPS || {})[curYear()];
      const f = d && d.fc.features.find((x) => String(x.id) === id);
      if (f) { input.value = f.properties.n; m.fitBounds(bboxOf(f.geometry), { padding: 60, maxZoom: 6, duration: 1600 }); }
    }
  }

  /* ----- สร้างแผนที่ครั้งเดียว แล้วย้าย DOM ไปมาระหว่างการ render ----- */
  function ensureMap() {
    if (LMAP.map) return true;
    LMAP.stage = document.createElement('div');
    LMAP.stage.className = 'map-stage';
    const ticks = [[0], [H_YEARS.indexOf(-1), 'tk-wide'], [H_YEARS.indexOf(1000)], [H_YEARS.indexOf(1500)], [H_YEARS.indexOf(1800), 'tk-wide'], [H_YEARS.indexOf(1900)], [H_YEARS.length]]
      .filter(([i]) => i >= 0);
    LMAP.stage.innerHTML = `<div class="lmap"></div>
      <div class="map-top">
        <div class="map-search">
          <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="M13 13l4 4"/></svg>
          <input id="msq" type="search" autocomplete="off" placeholder="ไปที่ประเทศ เมือง หรืออาณาจักร" aria-label="ค้นหาบนแผนที่">
          <div class="ms-res" id="msres" hidden></div>
        </div>
        <div class="map-ctrl">
          <div class="seg seg-map" role="group" aria-label="ภาพพื้นหลังแผนที่">
            <button type="button" data-action="map-layer" data-id="sat">ดาวเทียม</button>
            <button type="button" data-action="map-layer" data-id="terrain">ภูมิประเทศ</button>
          </div>
          <button type="button" class="map-btn map-btn-txt" data-action="map-3d" aria-pressed="false">3D</button>
          <button type="button" class="map-btn map-btn-txt" data-action="map-globe" aria-pressed="true">ลูกโลก</button>
          <button type="button" class="map-btn" data-action="map-full"></button>
        </div>
      </div>
      <div class="map-time">
        <div class="mt-row">
          <button type="button" class="map-btn mt-play" data-action="map-play"></button>
          <div class="mt-label"><span class="mt-year" id="mtyear"></span><span class="mt-sub" id="mtsub"></span></div>
          <div class="mt-steps">
            <button type="button" class="map-btn" data-action="map-step" data-id="-1" aria-label="ปีก่อนหน้า" title="ปีก่อนหน้า">${icon.left}</button>
            <button type="button" class="map-btn" data-action="map-step" data-id="1" aria-label="ปีถัดไป" title="ปีถัดไป">${icon.right}</button>
          </div>
        </div>
        <div class="mt-track">
          <input type="range" class="mt-range" id="mtrange" min="0" max="${H_YEARS.length}" step="1" aria-label="เลือกปีที่จะดูพรมแดน">
          <div class="mt-ticks" aria-hidden="true">${ticks.map(([i, cls]) => `<span class="${cls || ''}" data-i="${i}" style="left:${(i / H_YEARS.length) * 100}%"></span>`).join('')}</div>
        </div>
        <div class="mt-legend" id="mlegend"></div>
        <div class="mt-near" id="mnear"></div>
        <p class="map-note" id="mapnote" hidden>โหลดภาพจากเซิร์ฟเวอร์แผนที่ไม่ได้ จึงใช้ภาพสำรองที่ละเอียดน้อยกว่า</p>
      </div>`;
    LMAP.el = LMAP.stage.querySelector('.lmap');
    let m;
    try {
      m = new maplibregl.Map({
        container: LMAP.el, style: buildStyle(), center: [80, 18], zoom: MOBILE.matches ? 1.6 : 2.3, minZoom: 0.6, maxZoom: 10, maxPitch: 75,
        renderWorldCopies: LMAP.globe, // แผนที่แบนไม่ซ้ำโลก ส่วนลูกโลกต้องหมุนได้รอบโดยไม่ติดขอบ
        attributionControl: { compact: true }
      });
    } catch (_) {
      LMAP.stage = null; return false; // ไม่มี WebGL: ใช้แผนที่ SVG แทน
    }
    LMAP.map = m;
    // ดักตั้งแต่ตอนสร้าง: ภาพจากเซิร์ฟเวอร์ภายนอกมักล้มเหลวก่อนที่แผนที่จะโหลดเสร็จ
    m.on('error', (e) => {
      if (['sat', 'terrain', 'ref', 'dem'].includes(e.sourceId || '') && !LMAP.okTiles && ++LMAP.errors >= 3) enterFallback();
      if (e.sourceId === 'dem' && LMAP.is3d && !LMAP.fallback && ++LMAP.demErrors >= 3) enterFallback();
    });
    m.on('sourcedata', (e) => { if ((e.sourceId === 'sat' || e.sourceId === 'terrain') && e.tile) LMAP.okTiles = true; });
    // เก็บเครดิตเป็นปุ่ม i ไม่ให้บังแผนที่
    const foldCredit = () => { const at = LMAP.stage.querySelector('.maplibregl-ctrl-attrib'); if (at) { at.classList.remove('maplibregl-compact-show'); at.removeAttribute('open'); } };
    m.once('styledata', foldCredit); m.once('load', foldCredit);
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    m.on('style.load', () => { try { m.setProjection({ type: LMAP.globe ? 'globe' : 'mercator' }); } catch (_) { /* ไม่รองรับ */ } });
    m.on('load', () => {
      LMAP.ready = true;
      wireMapEvents();
      initCaps();
      updateMap();
      applyYear();
      if (LMAP.wantFallback) enterFallback();
      setTimeout(() => { if (!LMAP.okTiles) enterFallback(); }, 9000); // เผื่อเบราว์เซอร์บล็อกโดยไม่แจ้ง error
    });
    const range = LMAP.stage.querySelector('#mtrange');
    range.addEventListener('input', () => {
      stopPlay();
      setYearIdx(+range.value);
    });
    const q = LMAP.stage.querySelector('#msq');
    q.addEventListener('input', renderSearch);
    q.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { const first = LMAP.stage.querySelector('.ms-opt'); if (first) first.click(); }
      if (ev.key === 'Escape') { q.value = ''; renderSearch(); q.blur(); ev.stopPropagation(); }
    });
    syncMapButtons(); syncFull(); syncTimeUI();
    return true;
  }

  function updateMap() {
    if (!LMAP.ready) return;
    const m = LMAP.map;
    const cur = currentCountry() ? currentCountry().code : '';
    m.setFilter('modern-cur', ['==', ['get', 'code'], cur]);
    if (cur === LMAP.focus) return;
    LMAP.focus = cur;
    if (cur) {
      const b = countryBox(cur);
      if (b) m.fitBounds(b, { padding: 60, maxZoom: 5, duration: 0 });
    }
  }
  let libsDone = false;
  function renderMapView() {
    if (!libsDone) {
      el.list.innerHTML = '<p class="none">กำลังโหลดแผนที่</p>';
      loadMapLibs().then(() => { libsDone = true; if (state.view === 'map') renderMapView(); });
      return;
    }
    if (!hasGL() || !ensureMap()) { el.list.innerHTML = mapSVG(); return; }
    if (LMAP.stage.parentNode !== el.list) { el.list.innerHTML = ''; el.list.appendChild(LMAP.stage); }
    LMAP.map.resize();
    updateMap();
    applyYear();
  }

  // ไม่มี WebGL: แผนที่ SVG ปัจจุบัน คลิกประเทศได้
  function mapSVG() {
    if (!WORLD) return '';
    const cur = currentCountry() ? currentCountry().code : '';
    const label = (code) => `${cName(code)}, ${num(totalOf(code))} รายการ`;
    const attrs = (code) => `class="m-c" data-action="country" data-id="${code}" fill="${TONES[(C_BY.get(code) || {}).r] || TONES.glb}" data-cur="${code === cur}"`;
    return `<div class="map-box"><svg class="map" viewBox="0 0 ${WORLD.w} ${WORLD.h}" role="img" aria-label="แผนที่โลก ระบายสีตามภูมิภาค">${
      Object.entries(WORLD.shapes).map(([code, d]) => `<path d="${d}" ${attrs(code)}><title>${esc(label(code))}</title></path>`).join('')}${
      Object.entries(WORLD.dots).map(([code, [x, y]]) => `<circle cx="${x}" cy="${y}" r="3.2" ${attrs(code)}><title>${esc(label(code))}</title></circle>`).join('')}</svg></div>`;
  }

  /* ---------- render: detail ---------- */
  function relatedOf(e) {
    const ids = new Set(e.links);
    EVENTS.forEach((x) => { if (x.links.includes(e.id)) ids.add(x.id); });
    (BACK.get(e.id) || []).forEach((id) => ids.add(id));
    ids.delete(e.id);
    return [...ids].map((id) => BY_ID.get(id)).filter(Boolean).sort(byYear);
  }
  // ส่วนเชื่อมโยงของรายการละเอียด: ยุค → ผู้ปกครอง, ผู้ปกครอง → เหตุการณ์ในรัชกาล, อื่น ๆ → ผู้ปกครองและยุค
  function relSections(e) {
    const rel = relatedOf(e);
    if (e.kind === 'dyn') {
      const F = FULL[e.countries[0]];
      const p = F && F.periods.find((x) => x.item === e.id);
      const rulers = p ? F.items.filter((x) => x.ruler && x.period === p.id) : [];
      const leaders = p ? F.items.filter((x) => !x.ruler && x.kind === 'ruler' && x.period === p.id) : [];
      return [['ผู้ปกครองในยุคนี้', rulers.concat(leaders)]];
    }
    if (e.ruler) return [[e.ruler.office ? 'เหตุการณ์ในสมัยนี้' : 'เหตุการณ์ในรัชกาล', rel.filter((x) => !x.ruler && x.kind !== 'dyn')]];
    return [['เหตุการณ์ที่เกี่ยวข้อง', rel]];
  }
  function lifeText(r) {
    const age = r.age || (r.b != null && r.d != null ? String(r.d - r.b) : '');
    const ageText = age ? (r.office ? ', อายุ ' + age + ' ปี' : ', พระชนมายุ ' + age + ' พรรษา') : '';
    if (r.b == null && r.d == null) return ageText.slice(2);
    const y = (v) => (state.cal === 'ce' ? (v > 0 ? 'ค.ศ. ' + v : num(-v) + ' ปีก่อน ค.ศ.') : beLabel({ y: v }));
    if (r.d == null) return (r.office ? 'เกิด ' : 'พระราชสมภพ ') + y(r.b);
    return (r.b != null ? y(r.b) : '?') + ' ถึง ' + y(r.d) + ageText;
  }
  function factsHTML(e) {
    const rows = [];
    const link = (t, action, attrs) => `<button type="button" class="d-link" data-action="${action}" ${attrs}>${esc(t)}</button>`;
    const F = FULL[e.countries[0]];
    if (e.ruler) {
      const r = e.ruler;
      const o = !!r.office;
      if (r.pers) rows.push([o ? 'ชื่อเดิม' : 'พระนามเดิม', esc(r.pers + (r.zh ? ' ' + r.zh : ''))]);
      rows.push([o ? 'ตำแหน่ง' : 'ราชวงศ์หรือแคว้น', esc(r.sel ? r.state : r.state + (o ? ', คนที่ ' + r.n : ', องค์ที่ ' + r.n + ' จาก ' + r.total))]);
      if (reignYears(e)) rows.push(['ระยะเวลา', esc(reignYears(e))]);
      if (r.rel) rows.push([o ? 'ที่มา' : 'การสืบราชย์', esc(r.rel)]);
      const life = lifeText(r);
      if (life) rows.push([o ? 'ชีวิต' : 'พระชนม์ชีพ', esc(life)]);
      const sib = e.links.map((id) => BY_ID.get(id)).filter((x) => x && x.ruler && x.ruler.state === r.state);
      const prev = sib.find((x) => x.ruler.n < r.n), next = sib.find((x) => x.ruler.n > r.n);
      const inList = r.sel ? 'ในรายการ' : '';
      if (prev) rows.push([(o ? 'คนก่อนหน้า' : 'องค์ก่อนหน้า') + inList, link(prev.title, 'goto', `data-id="${prev.id}"`)]);
      if (next) rows.push([(o ? 'คนถัดไป' : 'องค์ถัดไป') + inList, link(next.title, 'goto', `data-id="${next.id}"`)]);
    } else if (e.kind) {
      rows.push(['ประเภท', KIND_LABEL[e.kind]]);
    }
    if (F && e.kind !== 'dyn' && F.periods.length) {
      const p = F.pBy.get(periodOf(e, F));
      if (p && p.item) rows.push(['ยุค', link(p.name, 'goto', `data-id="${p.item}"`)]);
    }
    if (e.date && !e.ruler) rows.push(['วันที่ตามบันทึก', esc(e.date)]);
    return rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  }

  // ภาพประกอบพร้อมเครดิต ถ้าไม่มีภาพที่เปิดให้ใช้ซ้ำ ให้ลิงก์ไปดูที่ต้นทางแทน
  function figureHTML(e) {
    const m = imgOf(e.id);
    if (!m) return refOf(e) ? `<p class="d-noimg">เรื่องนี้ยังไม่มีภาพที่เปิดให้ใช้ซ้ำ <a class="d-link" href="${wikiURL(refOf(e))}" target="_blank" rel="noopener">ดูภาพที่ต้นทางบน Wikipedia</a></p>` : '';
    const r = m.w / m.h;
    return `<figure class="d-fig"><a href="${filePage(m)}" target="_blank" rel="noopener" title="ดูภาพเต็มที่ Wikimedia Commons"><img class="${r > 1.15 && r < 2.3 && !/\.(svg|gif)$/i.test(m.name) ? 'fit' : ''}" src="${imgURL(m, 960)}" alt="ภาพประกอบ ${esc(e.title)}" decoding="async" data-img></a>
      <figcaption>ภาพ: ${esc(m.by)}, ${m.lic[1] ? `<a href="${esc(m.lic[1])}" target="_blank" rel="noopener license">${esc(m.lic[0])}</a>` : esc(m.lic[0])}, <a href="${filePage(m)}" target="_blank" rel="noopener">Wikimedia Commons</a></figcaption></figure>`;
  }
  // วิดีโอเล่นผ่านตัวเล่นของ YouTube จากช่องเจ้าของคลิป และโหลดเมื่อกดเท่านั้น
  function videoHTML(e) {
    const vids = (MEDIA.vid[e.id] || []).filter((v) => MEDIA.yt[v]);
    const name = refOf(e).replace(/^th:/, '') || e.title;
    const q = 'https://www.youtube.com/results?search_query=' + encodeURIComponent((/[ก-๙]/.test(e.title) && e.countries[0] === 'TH' ? e.title.replace(/[“”"]/g, '') : name) + (e.countries[0] === 'TH' ? ' ประวัติศาสตร์' : ' history documentary'));
    return `<section class="d-sec"><h3>ดูวิดีโอ</h3>${vids.map((v) => `<div class="vid"><button type="button" class="vid-play" data-action="play-video" data-id="${v}">${icon.play}<span><b>${esc(MEDIA.yt[v][0])}</b><small>${esc(MEDIA.yt[v][1])}${MEDIA.yt[v][2] ? ', ' + MEDIA.yt[v][2] : ''}</small></span></button></div>
      <p class="vid-credit">วิดีโอ: <a href="${esc(MEDIA.yt[v][3])}" target="_blank" rel="noopener">${esc(MEDIA.yt[v][1])}</a>, <a href="https://www.youtube.com/watch?v=${v}" target="_blank" rel="noopener">ดูบน YouTube</a>, ลิขสิทธิ์เป็นของเจ้าของช่อง</p>`).join('')}
      <a class="d-link vid-more" href="${q}" target="_blank" rel="noopener">${vids.length ? 'ค้นหาวิดีโอเรื่องนี้เพิ่มบน YouTube' : 'ค้นหาวิดีโอเรื่องนี้บน YouTube'}</a></section>`;
  }

  function renderDetail(items) {
    const e = BY_ID.get(state.sel);
    if (!e) { el.detail.innerHTML = ''; return; }
    const F = FULL[e.countries[0]];
    const era = F && F.periods.length ? F.pBy.get(periodOf(e, F)).name : eraOf(e.y).name;
    const idx = items.findIndex((x) => x.id === e.id);
    const prev = idx > 0 ? items[idx - 1] : null;
    const next = idx >= 0 && idx < items.length - 1 ? items[idx + 1] : null;
    const saved = state.mine.includes(e.id);
    const links = e.countries.map((c) => `<a class="d-link" href="#j=c:${c}" data-action="country" data-id="${c}">${esc(cName(c))}</a>`);
    const places = links.length > 8 ? links.slice(0, 8).join('') + `<span>และอีก ${links.length - 8} ประเทศ</span>` : links.join('');
    const nav = (x, ic, word) => `<button type="button" class="btn nav-btn" data-action="goto" data-id="${x ? x.id : ''}" ${x ? `title="${esc(x.title)}"` : 'disabled'} aria-label="${word}${x ? ': ' + esc(x.title) : ''}">${ic}</button>`;
    const back = pageName();
    el.detail.style.setProperty('--tone', TONES[e.region] || TONES.glb);
    el.detail.innerHTML = `
      <button type="button" class="d-back" data-action="close-detail">${icon.left}<span>${state.view === 'map' ? 'ปิดรายละเอียด' : 'กลับไปที่' + (/^[A-Za-z]/.test(back) ? ' ' : '') + esc(back)}</span></button>
      <div class="d-wrap">
        <p class="d-kicker">${esc(placeText(e))}<span>${esc(era)}</span></p>
        <h2 class="d-title">${esc(e.title)}</h2>
        <p class="d-year"><b>${esc(primaryYear(e))}</b><span>${esc(secondaryYear(e))}</span></p>
        ${figureHTML(e)}
        <p class="d-lead">${esc(e.summary)}</p>
        ${e.detail ? `<section class="d-sec"><h3>เกิดอะไรขึ้น</h3><p>${esc(e.detail)}</p></section>` : ''}
        ${e.why ? `<section class="d-sec"><h3>ทำไมถึงสำคัญ</h3><p>${esc(e.why)}</p></section>` : ''}
        ${videoHTML(e)}
        ${next ? `<button type="button" class="d-next" data-action="goto" data-id="${next.id}"><small>เรื่องถัดไป</small><b>${esc(next.title)}</b>${icon.right}</button>` : ''}
        ${relSections(e).filter(([, list]) => list.length).map(([h, list]) => `<section class="d-sec"><h3>${h}</h3><ul class="rel">${list.map((r) => `<li><button type="button" data-action="goto" data-id="${r.id}"><span class="rel-t">${esc(r.title)}</span><span class="rel-y">${esc(primaryYear(r))}</span></button></li>`).join('')}</ul></section>`).join('')}
        <section class="d-sec"><h3>ข้อมูลประกอบ</h3><dl class="d-facts">
          ${places ? `<div><dt>ประเทศ</dt><dd>${places}</dd></div>` : ''}
          <div><dt>หัวข้อ</dt><dd>${e.themes.map((t) => D.themes[t]).join(', ')}</dd></div>
          ${factsHTML(e)}
          ${refOf(e) ? `<div><dt>อ่านเพิ่มเติม</dt><dd><a class="d-link" href="${wikiURL(refOf(e))}" target="_blank" rel="noopener">${esc(refOf(e).replace(/^th:/, ''))} (Wikipedia)</a></dd></div>` : ''}
        </dl></section>
        ${e.kind ? '<p class="d-src">ข้อมูลอ้างอิงจาก Wikipedia และ Wikidata ภายใต้สัญญาอนุญาต CC BY-SA 4.0</p>' : ''}
      </div>
      <div class="d-bar">
        ${idx >= 0 ? nav(prev, icon.left, 'เหตุการณ์ก่อนหน้า') + `<span class="d-pos">${num(idx + 1)} / ${num(items.length)}</span>` + nav(next, icon.right, 'เหตุการณ์ถัดไป') : ''}
        <button type="button" class="btn save-btn" data-action="save" aria-pressed="${saved}">${icon.mark}<span>${saved ? 'เก็บแล้ว' : 'เก็บไว้อ่าน'}</span></button>
      </div>`;
  }

  /* ---------- render all ---------- */
  // เลื่อนหน้า: จอใหญ่เลื่อนในคอลัมน์กลาง มือถือเลื่อนทั้งหน้า
  const getScroll = () => (MOBILE.matches ? window.scrollY : el.list.scrollTop);
  const setScroll = (y) => { if (MOBILE.matches) window.scrollTo(0, y); else el.list.scrollTop = y; };
  const pageName = () => {
    const cc = currentCountry(), p = currentPreset();
    if (state.view === 'map') return 'แผนที่ประวัติศาสตร์';
    if (state.view === 'countries') return '';
    if (cc) return 'ประวัติศาสตร์' + cc.th;
    if (p) return p.name;
    if (state.journey === 'mine') return 'เรื่องที่เก็บไว้';
    if (state.journey === 'shared') return 'เรื่องที่มีคนส่งให้';
    return state.q ? 'ผลการค้นหา' : 'เส้นเวลาโลก';
  };

  function render(opts) {
    opts = opts || {};
    const a = document.activeElement;
    const keep = a && a.dataset && a.dataset.action ? `[data-action="${a.dataset.action}"]${a.dataset.id ? `[data-id="${CSS.escape(a.dataset.id)}"]` : ''}` : '';
    const isList = state.view === 'list';
    const items = isList ? visibleEvents() : [];
    if (isList && !items.some((e) => e.id === state.sel)) state.sel = items.length ? items[0].id : null;
    if (state.view === 'countries') state.sel = null;
    const groups = isList ? groupsOf(items) : [];
    const cc = isList && currentCountry(), pre = isList && currentPreset();
    el.layout.style.setProperty('--tone', cc ? TONES[cc.r] : pre ? STORY_TONES[pre.id] || TONES.glb : TONES.glb);
    el.layout.dataset.view = state.view;
    el.layout.dataset.detail = String(!!state.sel);
    renderNav();
    renderSide(groups, items.length);
    if (state.view === 'map') renderMapView();
    else if (isList) renderList(items, groups);
    else renderCountries();
    renderDetail(items);
    document.querySelectorAll('.seg button[data-cal]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cal === state.cal)));
    document.title = (pageName() ? pageName() + ' | ' : '') + 'ลำดับกาล ประวัติศาสตร์โลก';
    if (opts.push) history.pushState({}, '', urlOf()); else writeHash();
    if (opts.scroll != null) setScroll(opts.scroll);
    if (opts.reveal) revealSelected();
    if (keep && !document.contains(a)) { const n = document.querySelector(keep); if (n) n.focus({ preventScroll: true }); }
    spy();
  }

  // ไปหน้าใหม่: จำตำแหน่งเลื่อนของหน้าเดิมไว้ แล้วเพิ่มประวัติ ให้ปุ่มย้อนกลับพากลับมาที่เดิม
  function go(change, opts) {
    history.replaceState(Object.assign({}, history.state, { y: getScroll() }), '', location.href);
    if (isFull()) exitFull();
    stopPlay();
    document.body.classList.remove('side-open', 'detail-open');
    closeSearch();
    hideToast();
    change();
    const cc = state.view === 'list' && currentCountry();
    loadFull(cc ? [cc.code] : [], () => {
      render(Object.assign({ push: true, scroll: 0 }, opts));
      if (state.sel && opts && opts.reveal) remember();
      if (opts && opts.after) opts.after();
    });
  }
  function toList(journey) {
    state.view = 'list'; state.journey = journey; state.sel = null; state.shareMsg = '';
    state.q = ''; el.q.value = ''; clearFacets();
  }

  function revealSelected() {
    const node = state.sel && el.list.querySelector(`.ev[data-id="${CSS.escape(state.sel)}"]`);
    if (node) node.scrollIntoView({ block: 'nearest' });
  }

  // ไฮไลต์หัวข้อในคอลัมน์ซ้ายตามตำแหน่งที่เลื่อนอยู่
  function spy() {
    const rows = el.side.querySelectorAll('.s-jumps .s-row');
    if (!rows.length) return;
    const top = (MOBILE.matches ? 0 : el.list.getBoundingClientRect().top) + 120;
    let cur = null;
    for (const s of el.list.querySelectorAll('[data-group]')) { if (!cur || s.getBoundingClientRect().top <= top) cur = s.dataset.group; else break; }
    rows.forEach((r) => { if (r.dataset.id === cur) r.setAttribute('aria-current', 'location'); else r.removeAttribute('aria-current'); });
  }
  let spyTick = 0;
  const onScroll = () => { if (!spyTick) spyTick = requestAnimationFrame(() => { spyTick = 0; spy(); }); };
  el.list.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  function jumpTo(id) {
    const s = el.list.querySelector(`[data-group="${CSS.escape(id)}"]`);
    if (s) s.scrollIntoView({ block: 'start' });
  }

  function select(id, opts) {
    if (!BY_ID.has(id)) return;
    const changed = state.sel !== id;
    const node = state.view === 'list' && el.list.querySelector(`.ev[data-id="${CSS.escape(id)}"]`);
    state.sel = id;
    if (node) {
      // รายการยาวหลายพันแถว: เปลี่ยนเฉพาะแถวที่เลือกกับแผงรายละเอียด ไม่วาดรายการใหม่ทั้งหมด
      el.list.querySelectorAll('.ev[aria-current]').forEach((b) => b.removeAttribute('aria-current'));
      node.setAttribute('aria-current', 'true');
      renderDetail(visibleEvents());
      writeHash();
      if (opts && opts.reveal) revealSelected();
    } else render({ reveal: opts && opts.reveal });
    if (changed) el.detail.scrollTop = 0;
    if (opts && opts.open && MOBILE.matches) openDetail();
    remember();
  }
  // จำเรื่องล่าสุดที่ผู้ใช้เลือกอ่านเอง เพื่อให้หน้าแรกพากลับมาต่อได้
  function remember() {
    const e = BY_ID.get(state.sel);
    if (!e || state.view !== 'list' || state.q || state.journey === 'shared') return;
    const p = new URLSearchParams(hashOf(false)); p.set('e', e.id);
    state.last = { hash: p.toString(), title: e.title, page: pageName() };
    writeStore();
  }

  /* ---------- รายละเอียดเต็มจอบนมือถือ ---------- */
  function openDetail() {
    if (document.body.classList.contains('detail-open')) return;
    history.replaceState(Object.assign({}, history.state, { y: getScroll() }), '', location.href);
    document.body.classList.add('detail-open');
    history.pushState({ detail: true }, '', urlOf());
  }
  function closeDetail() {
    if (state.view === 'map' && !MOBILE.matches) { state.sel = null; render(); return; }
    if (history.state && history.state.detail) history.back();
    else { document.body.classList.remove('detail-open'); if (state.view === 'map') state.sel = null; render(); }
  }

  /* ---------- URL ---------- */
  function hashOf(withSel) {
    const p = new URLSearchParams();
    if (state.view === 'map') {
      p.set('v', 'map');
      if (state.journey.startsWith('c:')) p.set('j', state.journey);
      if (histMode()) p.set('my', String(curYear()));
    } else if (state.view === 'list') {
      if (state.journey === 'all') p.set('v', 'world');
      else if (state.journey === 'shared') p.set('mine', state.shared.join(','));
      else p.set('j', state.journey);
      if (state.eras.size) p.set('era', [...state.eras].join(','));
      if (state.regions.size) p.set('r', [...state.regions].join(','));
      if (state.themes.size) p.set('t', [...state.themes].join(','));
      if (state.kinds.size) p.set('k', [...state.kinds].join(','));
      if (state.q) p.set('q', state.q);
    } else {
      Object.entries(state.cf).forEach(([k, v]) => { if (v.trim()) p.set('c' + k, v.trim()); });
    }
    // บนมือถือใส่รหัสเหตุการณ์เฉพาะตอนเปิดอ่าน ลิงก์ที่แชร์จึงเปิดตรงหน้าที่ผู้ส่งเห็น
    if (withSel && state.sel && (!MOBILE.matches || document.body.classList.contains('detail-open'))) p.set('e', state.sel);
    return p.toString();
  }
  function urlOf() {
    const h = hashOf(true);
    return location.pathname + location.search + (h ? '#' + h : '');
  }
  const writeHash = () => history.replaceState(history.state, '', urlOf());

  function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    const list = (k, valid) => (p.get(k) || '').split(',').filter((x) => x && valid(x));
    const j = p.get('j');
    state.journey = 'all'; state.shared = []; state.sel = null; state.q = ''; clearFacets();
    if (j && (j === 'mine' || D.journeys.some((x) => x.id === j) || (j.startsWith('c:') && C_BY.has(j.slice(2))))) state.journey = j;
    const shared = list('mine', (id) => BY_ID.has(id));
    if (shared.length) {
      if (shared.join() === state.mine.join()) state.journey = 'mine';
      else { state.shared = shared; state.journey = 'shared'; }
    }
    // ลิงก์รุ่นก่อนไม่มี v สำหรับเส้นเวลารวม: ถ้ามีเหตุการณ์หรือตัวกรองให้เปิดเส้นเวลา
    const v = p.get('v');
    state.view = v === 'map' ? 'map' : v === 'world' || state.journey !== 'all' || ['e', 'era', 'r', 't', 'k', 'q'].some((k) => p.get(k)) ? 'list' : 'countries';
    const my = H_YEARS.indexOf(Number(p.get('my')));
    const cv = (k, ok) => { const x = p.get('c' + k) || ''; return ok(x) ? x : ''; };
    state.cf = { q: cv('q', () => true), r: cv('r', (x) => REGION_IDS.includes(x)), era: cv('era', (x) => ERA_BY_ID.has(x)), t: cv('t', (x) => x in D.themes), s: cv('s', (x) => x === 'n') };
    LMAP.yearIdx = state.view === 'map' && p.has('my') && my >= 0 ? my : H_YEARS.length;
    list('era', (x) => ERA_BY_ID.has(x)).forEach((x) => state.eras.add(x));
    list('r', (x) => x in D.regions).forEach((x) => state.regions.add(x));
    list('t', (x) => x in D.themes).forEach((x) => state.themes.add(x));
    list('k', (x) => x in KIND_LABEL).forEach((x) => state.kinds.add(x));
    state.q = (p.get('q') || '').trim().toLowerCase(); el.q.value = state.q;
    const e = p.get('e');
    if (e && BY_ID.has(e)) state.sel = e;
  }
  // เนื้อหาละเอียดที่ URL อ้างถึง ต้องโหลดก่อนอ่าน hash เพื่อให้ตรวจรหัสรายการได้
  function neededFull() {
    const p = new URLSearchParams(location.hash.slice(1));
    const need = new Set();
    const j = p.get('j') || '';
    if (j.startsWith('c:') && FULL_INDEX[j.slice(2)]) need.add(j.slice(2));
    [...state.mine, p.get('e') || '', ...(p.get('mine') || '').split(',')].forEach((id) => { const c = fullCodeOf(id); if (c) need.add(c); });
    if (p.get('q')) Object.keys(FULL_INDEX).forEach((c) => need.add(c));
    return [...need];
  }
  window.addEventListener('popstate', () => {
    const wasOpen = document.body.classList.contains('detail-open');
    const open = !!(history.state && history.state.detail);
    const y = (history.state && history.state.y) || 0;
    document.body.classList.remove('side-open');
    if (isFull()) exitFull();
    closeSearch();
    // ปิดหน้ารายละเอียดบนมือถือ: รายการข้างหลังยังเป็นชุดเดิม ไม่ต้องวาดใหม่
    const bare = new URLSearchParams(location.hash.slice(1)); bare.delete('e');
    if (wasOpen && !open && bare.toString() === hashOf(false)) {
      document.body.classList.remove('detail-open');
      if (state.view === 'map') state.sel = null;
      writeHash();
      return;
    }
    stopPlay();
    loadFull(neededFull(), () => {
      readHash();
      // ลิงก์ที่วางลงในแท็บเดิมไม่มี state: ถ้าชี้ไปที่เรื่องใดให้เปิดเรื่องนั้นเลย
      const direct = !history.state && state.sel && MOBILE.matches;
      document.body.classList.toggle('detail-open', open && MOBILE.matches);
      render({ scroll: y, reveal: !!direct });
      if (direct) openDetail();
    });
  });

  /* ---------- เรื่องที่เก็บไว้ ---------- */
  function commitMine() {
    state.mine = [...new Set(state.mine)].filter((id) => BY_ID.has(id)).sort((a, b) => BY_ID.get(a).y - BY_ID.get(b).y);
    writeStore();
  }
  function toggleSave(id) {
    const had = state.mine.includes(id);
    if (had) state.mine = state.mine.filter((x) => x !== id); else state.mine.push(id);
    commitMine();
    if (state.journey === 'mine' && state.view === 'list') {
      const y = getScroll();
      if (had && state.sel === id) state.sel = null;
      render({ scroll: y });
      if (!state.sel && document.body.classList.contains('detail-open')) closeDetail();
    } else syncSaved();
    toast(had ? 'เอาออกแล้ว' : 'เก็บแล้ว รวม ' + num(state.mine.length) + ' เรื่อง', id, !had);
  }
  // จำนวนที่เปลี่ยนมีแค่ปุ่มกับตัวเลขบนเมนู ไม่ต้องวาดรายการยาวใหม่
  function syncSaved() {
    renderNav();
    el.list.querySelectorAll('.mark').forEach((b) => {
      const on = state.mine.includes(b.dataset.id);
      if ((b.getAttribute('aria-pressed') === 'true') === on) return;
      b.outerHTML = markBtn(BY_ID.get(b.dataset.id), on);
    });
    const d = el.detail.querySelector('.save-btn');
    if (d) { const on = state.mine.includes(state.sel); d.setAttribute('aria-pressed', String(on)); d.lastElementChild.textContent = on ? 'เก็บแล้ว' : 'เก็บไว้อ่าน'; }
  }
  const tEl = $('#toast');
  function toast(text, undoId, link) {
    tEl.innerHTML = `<span>${esc(text)}</span>${link && !(state.view === 'list' && state.journey === 'mine') ? '<button type="button" data-action="tab" data-id="mine">ดูที่เก็บไว้</button>' : ''}${undoId ? `<button type="button" data-action="undo" data-id="${undoId}">เลิกทำ</button>` : ''}`;
    tEl.classList.add('on');
    clearTimeout(toast.t);
    toast.t = setTimeout(hideToast, 5000);
  }
  function hideToast() { tEl.classList.remove('on'); }

  async function share() {
    const url = location.href.split('#')[0] + '#mine=' + state.mine.join(',');
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = url; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (__) { ok = false; }
      ta.remove();
    }
    const say = (t) => { state.shareMsg = t; const n = el.list.querySelector('.share-status'); if (n) n.textContent = t; };
    say(ok ? 'คัดลอกแล้ว' : 'คัดลอกไม่สำเร็จ');
    clearTimeout(share.t);
    share.t = setTimeout(() => say(''), 2400);
  }

  function step(dir) {
    const items = visibleEvents();
    if (!items.length) return;
    const i = items.findIndex((e) => e.id === state.sel);
    const n = items[Math.min(items.length - 1, Math.max(0, (i < 0 ? 0 : i + dir)))];
    if (n) select(n.id, { reveal: true });
  }

  /* ---------- ค้นหา: พิมพ์แล้วเห็นประเทศและเหตุการณ์ที่ตรงทันที โดยหน้าที่อ่านอยู่ไม่เปลี่ยน ---------- */
  let sIdx = -1;
  const typed = () => el.q.value.trim().toLowerCase();
  const hayTitle = (e) => (e.title + ' ' + (e.aka || '')).toLowerCase();
  function countryHits(q) {
    const rank = (c) => {
      const th = c.th.toLowerCase(), en = c.en.toLowerCase();
      if (th === q || en === q || c.code.toLowerCase() === q) return 0;
      return th.startsWith(q) || en.startsWith(q) ? 1 : th.includes(q) || en.includes(q) ? 2 : (AKA[c.code] || '').split(' ').some((w) => w.startsWith(q)) ? 2 : 9;
    };
    return COUNTRIES.map((c) => [rank(c), c]).filter(([r]) => r < 9)
      .sort((a, b) => a[0] - b[0] || a[1].th.localeCompare(b[1].th, 'th')).map((x) => x[1]);
  }
  function renderResults() {
    const q = typed();
    sIdx = -1; el.q.removeAttribute('aria-activedescendant');
    if (!q) { closePanel(); return; }
    const cs = countryHits(q).slice(0, 4);
    const all = searchPool().filter((e) => hit(e, q));
    // ชื่อเรื่องที่ตรงคำค้นมาก่อน แล้วจึงเรียงตามเวลา
    const top = all.map((e) => [hayTitle(e).includes(q) ? 0 : 1, e]).sort((a, b) => a[0] - b[0] || a[1].y - b[1].y).slice(0, 6).map((x) => x[1]);
    let i = 0;
    const row = (action, id, a, b) => `<button type="button" role="option" aria-selected="false" id="so${i++}" tabindex="-1" class="sr-row" data-action="${action}" data-id="${esc(id)}"><span>${a}</span><small>${b}</small></button>`;
    const pending = Object.keys(FULL_INDEX).some((c) => !FULL[c]);
    el.sres.innerHTML =
      (cs.length ? '<div class="sr-h">ประเทศ</div>' + cs.map((c) => row('country', c.code, esc(c.th), esc(c.en) + ', ' + num(totalOf(c.code)) + ' รายการ')).join('') : '') +
      (top.length ? '<div class="sr-h">เหตุการณ์และบุคคล</div>' + top.map((e) => row('open-event', e.id, esc(e.title), esc(primaryYear(e)) + ', ' + esc(placeText(e)))).join('') : '') +
      (all.length > top.length ? row('search-all', '', 'ดูผลลัพธ์ทั้งหมด', num(all.length) + ' รายการ') : '') +
      (!cs.length && !top.length ? `<p class="sr-none">${pending ? 'กำลังค้นหา' : 'ไม่พบคำนี้ ลองคำที่สั้นลง ชื่อภาษาอังกฤษ หรือเลขปี'}</p>` : '');
    el.sres.hidden = false; el.q.setAttribute('aria-expanded', 'true');
  }
  function closePanel() { el.sres.hidden = true; el.q.setAttribute('aria-expanded', 'false'); sIdx = -1; }
  function closeSearch() { closePanel(); document.body.classList.remove('search-open'); el.q.blur(); }
  function openSearch() { document.body.classList.add('search-open'); el.q.focus(); el.q.select(); }
  function moveResult(d) {
    const rows = [...el.sres.querySelectorAll('.sr-row')];
    if (el.sres.hidden || !rows.length) return;
    sIdx = sIdx < 0 ? (d > 0 ? 0 : rows.length - 1) : (sIdx + d + rows.length) % rows.length;
    rows.forEach((r, k) => r.setAttribute('aria-selected', String(k === sIdx)));
    el.q.setAttribute('aria-activedescendant', rows[sIdx].id);
    rows[sIdx].scrollIntoView({ block: 'nearest' });
  }
  function searchAll() {
    const q = typed(); if (!q) return;
    loadFull(Object.keys(FULL_INDEX), () => go(() => { toList('all'); state.q = q; el.q.value = q; }));
  }
  let qTimer;
  el.q.addEventListener('input', () => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => {
      renderResults();
      if (typed().length >= 2) loadFull(Object.keys(FULL_INDEX), () => { if (document.activeElement === el.q && sIdx < 0) renderResults(); });
    }, 120);
  });
  el.q.addEventListener('focus', () => { if (typed()) renderResults(); });
  el.q.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); moveResult(ev.key === 'ArrowDown' ? 1 : -1); }
    else if (ev.key === 'Escape') { el.q.value = state.q; closeSearch(); }
    else if (ev.key === 'Enter') {
      ev.preventDefault();
      clearTimeout(qTimer);
      const rows = el.sres.querySelectorAll('.sr-row');
      if (sIdx >= 0 && rows[sIdx]) { rows[sIdx].click(); return; }
      const c = typed() && countryHits(typed())[0];
      if (c && [c.th, c.en, c.code].some((n) => n.toLowerCase() === typed())) openCountry(c.code); else searchAll();
    }
  });
  document.addEventListener('pointerdown', (ev) => { if (!el.search.contains(ev.target)) closePanel(); });

  /* ---------- actions ---------- */
  const openCountry = (code) => go(() => toList('c:' + code));
  // เปิดเหตุการณ์จากที่อื่น: ใช้บริบทของมันเอง (ประเทศของเหตุการณ์ หรือเส้นเวลาโลก)
  function openEvent(id) {
    const e = BY_ID.get(id); if (!e) return;
    go(() => { toList(e.countries[0] ? 'c:' + e.countries[0] : 'all'); state.sel = id; },
      { reveal: true, after: () => { if (MOBILE.matches) openDetail(); } });
  }

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-action]');
    if (!t || t.disabled) return;
    if (t.tagName === 'A') {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return; // เปิดแท็บใหม่ตามปกติ
      ev.preventDefault();
    }
    const { action, id, key } = t.dataset;
    switch (action) {
      case 'tab':
        go(() => {
          if (id === 'countries') { toList('all'); state.view = 'countries'; state.cf = NO_CF(); }
          else if (id === 'map') { state.view = 'map'; state.sel = null; state.journey = 'all'; }
          else toList(id === 'world' ? 'all' : id === 'stories' ? firstStory : 'mine');
        }); break;
      case 'region': go(() => { toList('all'); state.view = 'countries'; state.cf = NO_CF(); }, { after: () => jumpTo(id) }); break;
      case 'journey': go(() => toList(id)); break;
      case 'country': openCountry(id); break;
      case 'open-map': go(() => { state.view = 'map'; state.sel = null; state.journey = 'c:' + id; }); break;
      case 'jump':
        if (state.view === 'countries' && state.cf.s) { state.cf.r = id; render(); applyCF(); } else jumpTo(id);
        break;
      case 'cf-clear': state.cf = NO_CF(); render(); applyCF(); $('#cfq').focus({ preventScroll: true }); break;
      case 'facet':
        if (state[key].has(id)) state[key].delete(id); else state[key].add(id);
        render({ scroll: 0 }); break;
      case 'clear-facets': clearFacets(); render({ scroll: 0 }); break;
      case 'toggle-filters': document.body.classList.toggle('side-open'); break;
      case 'skip': el.list.focus(); break;
      case 'search-open': openSearch(); break;
      case 'search-close': el.q.value = state.q; closeSearch(); break;
      case 'search-all': searchAll(); break;
      case 'open-event': openEvent(id); break;
      case 'select': select(id, { open: true }); break;
      case 'goto':
        if (state.view === 'list' && visibleEvents().some((e) => e.id === id)) select(id, { reveal: true });
        else openEvent(id);
        break;
      case 'save': toggleSave(state.sel); break;
      case 'mark': { toggleSave(id); const b = el.list.querySelector(`.mark[data-id="${CSS.escape(id)}"]`); if (b) b.focus({ preventScroll: true }); break; }
      case 'undo': toggleSave(id); hideToast(); break;
      case 'resume':
        history.replaceState(Object.assign({}, history.state, { y: getScroll() }), '', location.href);
        history.pushState({}, '', '#' + state.last.hash);
        loadFull(neededFull(), () => { readHash(); render({ scroll: 0, reveal: true }); if (state.sel && MOBILE.matches) openDetail(); });
        break;
      case 'over': {
        const r = t.getBoundingClientRect(), y = axisYear(Math.max(0, Math.min(100, ((ev.clientX - r.left) / r.width) * 100)));
        const near = visibleEvents().reduce((a, b) => (Math.abs(axisPos(b.y) - axisPos(y)) < Math.abs(axisPos(a.y) - axisPos(y)) ? b : a));
        select(near.id); const n = el.list.querySelector('.ev[aria-current]'); if (n) n.scrollIntoView({ block: 'center' });
        break;
      }
      case 'save-all': state.mine.push(...baseEvents().map((e) => e.id)); commitMine(); render(); toast('เก็บแล้ว รวม ' + num(state.mine.length) + ' เรื่อง', '', true); break;
      case 'adopt': go(() => { state.mine.push(...state.shared); commitMine(); state.shared = []; toList('mine'); }); break;
      case 'share': share(); break;
      case 'close-detail': closeDetail(); break;
      case 'play-video':
        t.parentNode.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0" title="${esc(MEDIA.yt[id][0])}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
        break;
      case 'map-layer': setLayer(id); break;
      case 'map-full': toggleFull(); break;
      case 'map-3d': toggle3d(); break;
      case 'map-globe': toggleGlobe(); break;
      case 'map-play': togglePlay(); break;
      case 'map-step': stopPlay(); setYearIdx(LMAP.yearIdx + Number(id)); break;
      case 'map-pick': pickResult(t.dataset.t, id); break;
      case 'map-event': if (isFull()) exitFull(); select(id, { open: true }); break;
    }
  });

  document.addEventListener('input', (ev) => { if (ev.target.id === 'cfq') { state.cf.q = ev.target.value; applyCF(); } });
  document.addEventListener('keydown', (ev) => {
    if (ev.target.id !== 'cfq') return;
    if (ev.key === 'Enter') { const a = el.list.querySelector('.ct-row'); if (a && state.cf.q.trim()) a.click(); }
    if (ev.key === 'Escape') { ev.target.value = state.cf.q = ''; applyCF(); }
  });
  document.addEventListener('change', (ev) => {
    const s = ev.target;
    if (s.matches('select[data-cf]')) { state.cf[s.dataset.cf] = s.value; applyCF(); }
    if (s.matches('select[data-jump]') && s.value) { jumpTo(s.value); s.value = ''; }
    if (s.matches('select[data-story]')) { const id = s.value; go(() => toList(id)); }
  });

  document.querySelectorAll('.seg button[data-cal]').forEach((b) => b.addEventListener('click', () => {
    const y = getScroll();
    state.cal = b.dataset.cal; writeStore(); render({ scroll: y });
  }));

  document.addEventListener('keydown', (ev) => {
    if (ev.target.matches('input, textarea, select') || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const inList = state.view === 'list';
    switch (ev.key) {
      case '/': ev.preventDefault(); openSearch(); break;
      case 'ArrowDown': case 'j': if (inList) { ev.preventDefault(); step(1); } break;
      case 'ArrowUp': case 'k': if (inList) { ev.preventDefault(); step(-1); } break;
      case 's': case 'S': case 'ห': if (state.sel) toggleSave(state.sel); break;
      case 'Escape':
        if (isFull()) exitFull();
        else if (document.body.classList.contains('side-open')) document.body.classList.remove('side-open');
        else if (document.body.classList.contains('detail-open') || (state.view === 'map' && state.sel)) closeDetail();
        break;
      case 'f': case 'F': case 'ด': if (state.view === 'map' && LMAP.stage) toggleFull(); break;
    }
  });
  MOBILE.addEventListener('change', () => { document.body.classList.remove('detail-open', 'side-open'); render(); });

  /* ---------- start ---------- */
  history.scrollRestoration = 'manual';
  loadFull(neededFull(), () => {
    state.mine = state.mine.filter((id) => BY_ID.has(id));
    readHash();
    const direct = state.sel;
    const wasDetail = history.state && history.state.detail;
    if (MOBILE.matches && wasDetail) document.body.classList.add('detail-open');
    render({ reveal: true });
    if (direct && MOBILE.matches && !wasDetail) openDetail();
  });
})();
