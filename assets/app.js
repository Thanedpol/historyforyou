/* ลำดับกาล — แอปฝั่งหน้าเว็บ (Vanilla JS ไม่ต้อง build)
 * state เดียว → render ทั้งหน้าใหม่ทุกครั้งที่มีการเปลี่ยนแปลง
 * สถานะสำคัญถูกเขียนลง URL hash เพื่อแชร์ลิงก์ได้ และ Journey ส่วนตัวเก็บใน localStorage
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
  const STORE_KEY = 'lamdabkan:v1';
  const MOBILE = window.matchMedia('(max-width: 900px)');

  const $ = (s) => document.querySelector(s);
  const el = {
    q: $('#q'), nav: $('#nav'),
    filters: $('#filters'), list: $('#list'), detail: $('#detail')
  };

  /* ---------- storage ---------- */
  function readStore() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (_) { return {}; }
  }
  function writeStore() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ cal: state.cal, mine: state.mine, layer: LMAP.layer, globe: LMAP.globe })); } catch (_) { /* private mode */ }
  }

  const stored = readStore();
  const state = {
    cal: stored.cal === 'be' ? 'be' : 'ce',
    mine: Array.isArray(stored.mine) ? stored.mine.filter((id) => typeof id === 'string') : [],   // ตรวจกับข้อมูลจริงตอนเริ่มหลังโหลดเนื้อหาละเอียด
    journey: 'all',            // all | <preset id> | mine | shared | c:<รหัสประเทศ>
    view: 'list',              // list | map
    cq: '',
    shared: [],
    eras: new Set(), regions: new Set(), themes: new Set(), kinds: new Set(),
    q: '', sel: null, shareMsg: ''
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
  // ในคอลัมน์ปี: ให้ "ราว" ขึ้นบรรทัดของตัวเองได้ แต่ตัวเลขกับหน่วยไม่แยกจากกัน
  const tightYear = (s) => esc(s).replace(/^ราว /, 'ราว\u0001').replace(/ /g, '&nbsp;').replace('\u0001', ' ');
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
    play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7-4.5z" fill="currentColor" stroke="none"/></svg>',
    pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 3.5v9M10.5 3.5v9" stroke-width="2.2"/></svg>'
  };


  /* ---------- data selection ---------- */
  function currentPreset() { return D.journeys.find((j) => j.id === state.journey) || null; }
  function currentCountry() { return state.journey.startsWith('c:') ? C_BY.get(state.journey.slice(2)) || null : null; }
  const countryEvents = (code) => EVENTS.filter((e) => e.countries.includes(code));

  function baseEvents() {
    let ids = null;
    if (state.journey === 'mine') ids = state.mine;
    else if (state.journey === 'shared') ids = state.shared;
    else if (currentPreset()) ids = currentPreset().ids;
    else if (currentCountry()) {
      const code = currentCountry().code;
      return FULL[code] ? fullList(code) : countryEvents(code);
    }
    if (!ids) {
      // ค้นหาจากหน้าเส้นเวลารวม: รวมรายการละเอียดของประเทศที่โหลดแล้วด้วย
      const codes = Object.keys(FULL);
      if (!state.q || !codes.length) return EVENTS;
      return EVENTS.concat(...codes.map((c) => FULL[c].items)).sort(byYear);
    }
    return ids.map((id) => BY_ID.get(id)).filter(Boolean).sort(byYear);
  }

  function matches(e, skip) {
    if (skip !== 'era' && state.eras.size && !state.eras.has(eraOf(e.y).id)) return false;
    if (skip !== 'region' && state.regions.size && !state.regions.has(e.region)) return false;
    if (skip !== 'theme' && state.themes.size && !e.themes.some((t) => state.themes.has(t))) return false;
    if (skip !== 'kind' && state.kinds.size && !state.kinds.has(kindOf(e))) return false;
    if (state.q && !HAY.get(e.id).includes(state.q)) return false;
    return true;
  }

  function visibleEvents() { return baseEvents().filter((e) => matches(e)); }
  const filterCount = () => state.eras.size + state.regions.size + state.themes.size + state.kinds.size + (state.q ? 1 : 0);

  function ensureSelection(items) {
    if (!items.some((e) => e.id === state.sel)) state.sel = items.length ? items[0].id : null;
  }

  /* ---------- render: เมนูหลัก (เส้นเวลา / แผนที่ / Journey ของฉัน) ---------- */
  function currentTab() {
    if (state.view === 'map') return 'map';
    return state.journey === 'mine' || state.journey === 'shared' ? 'mine' : 'list';
  }
  function renderNav() {
    const tab = currentTab();
    const item = (id, label, extra) =>
      `<button type="button" class="nav-item" data-action="tab" data-id="${id}" aria-current="${tab === id ? 'page' : 'false'}">${label}${extra || ''}</button>`;
    el.nav.innerHTML =
      item('list', 'เส้นเวลา') +
      item('map', 'แผนที่') +
      item('mine', 'Journey ของฉัน', state.mine.length ? `<span class="nav-n">${state.mine.length}</span>` : '');
  }

  /* ---------- render: ตัวกรองด้านซ้าย เรียงตามลำดับการตัดสินใจ ---------- */
  function countryCounts() {
    const m = new Map();
    EVENTS.forEach((e) => { if (matches(e)) e.countries.forEach((c) => m.set(c, (m.get(c) || 0) + 1)); });
    return m;
  }

  function initFilters() {
    el.filters.innerHTML = `<div id="fstory"></div>
      <div class="f-group"><h2 class="f-title"><label for="cq">ประเทศ</label><span id="cclear"></span></h2>
        <input id="cq" class="f-search" type="search" autocomplete="off" placeholder="ชื่อประเทศ ภาษาไทยหรืออังกฤษ">
        <div id="cres" class="cres"></div></div>
      <div id="fdyn"></div>`;
    el.cq = $('#cq'); el.cres = $('#cres'); el.fdyn = $('#fdyn'); el.fstory = $('#fstory'); el.cclear = $('#cclear');
    el.cq.addEventListener('input', () => { state.cq = el.cq.value.trim().toLowerCase(); renderCountryResults(); });
    el.cq.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { const first = el.cres.querySelector('[data-action="country"]'); if (first) first.click(); }
    });
  }

  function optHTML({ action, key, id, label, sub, n, on, radio }) {
    return `<button type="button" class="f-opt${radio ? ' is-radio' : ''}" data-action="${action}" ${key ? `data-key="${key}"` : ''} data-id="${id}" aria-pressed="${on}" data-zero="${n === 0}">
      <span class="f-box" aria-hidden="true"></span><span class="f-label">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="n">${n}</span></button>`;
  }

  function renderCountryResults() {
    const counts = countryCounts();
    const q = state.cq;
    const cc = currentCountry();
    let list = COUNTRIES.filter((c) => !q || c.th.toLowerCase().includes(q) || c.en.toLowerCase().includes(q) || c.code.toLowerCase() === q);
    const total = (c) => (counts.get(c.code) || 0) + (FULL_INDEX[c.code] ? FULL_INDEX[c.code].n : 0);
    list.sort((a, b) => total(b) - total(a) || a.th.localeCompare(b.th, 'th'));
    list = list.slice(0, q ? 8 : 5);
    if (cc && !q && !list.includes(cc)) list = [cc, ...list.slice(0, 4)];
    el.cclear.innerHTML = cc ? '<button type="button" class="link-btn" data-action="journey" data-id="all">ล้าง</button>' : '';
    el.cres.innerHTML = list.length
      ? list.map((c) => optHTML({ action: 'country', id: c.code, label: c.th, sub: c.en, n: (counts.get(c.code) || 0) + (FULL_INDEX[c.code] ? FULL_INDEX[c.code].n : 0), on: !!cc && cc.code === c.code, radio: true })).join('')
      : '<p class="cres-note">ไม่พบประเทศชื่อนี้</p>';
  }

  function renderFilters() {
    const scopeAll = state.journey === 'all';
    el.fstory.innerHTML = `<div class="f-group"><h2 class="f-title">เรื่องเล่า</h2>${
      optHTML({ action: 'journey', id: 'all', label: 'ทุกเหตุการณ์', n: EVENTS.length, on: scopeAll, radio: true }) +
      D.journeys.map((j) => optHTML({ action: 'journey', id: j.id, label: j.name, n: j.ids.length, on: state.journey === j.id, radio: true })).join('')
    }</div>`;
    renderCountryResults();
    const base = baseEvents();
    const group = (key, title, entries, countFn) => {
      const set = state[key];
      return `<div class="f-group"><h2 class="f-title">${title}${set.size ? `<button type="button" class="link-btn" data-action="clear-facet" data-key="${key}">ล้าง</button>` : ''}</h2>${
        entries.map(([k, label, sub]) => optHTML({ action: 'facet', key, id: k, label, sub, n: countFn(k), on: set.has(k) })).join('')}</div>`;
    };
    const eBase = base.filter((e) => matches(e, 'era'));
    const rBase = base.filter((e) => matches(e, 'region'));
    const tBase = base.filter((e) => matches(e, 'theme'));
    let kindsHTML = '';
    if (countryFull()) {
      const kBase = base.filter((e) => matches(e, 'kind'));
      const kc = new Map();
      kBase.forEach((e) => kc.set(kindOf(e), (kc.get(kindOf(e)) || 0) + 1));
      const present = KIND_ORDER.filter((k) => base.some((e) => kindOf(e) === k));
      kindsHTML = group('kinds', 'ประเภท', present.map((k) => [k, KIND_LABEL[k]]), (k) => kc.get(k) || 0);
    }
    el.fdyn.innerHTML = kindsHTML +
      group('eras', 'ยุค', D.eras.map((x) => [x.id, x.name, x.range]), (k) => eBase.filter((e) => eraOf(e.y).id === k).length) +
      group('regions', 'ภูมิภาค', Object.entries(D.regions), (k) => rBase.filter((e) => e.region === k).length) +
      group('themes', 'หัวข้อ', Object.entries(D.themes), (k) => tBase.filter((e) => e.themes.includes(k)).length);
  }

  /* ---------- render: list ---------- */
  function spanYears(items) {
    return items.length < 2 ? 0 : yearsBetween(items[0], items[items.length - 1]);
  }

  function scopeParts() {
    const parts = [];
    state.eras.forEach((id) => parts.push(ERA_BY_ID.get(id).name));
    state.regions.forEach((id) => parts.push(D.regions[id]));
    state.themes.forEach((id) => parts.push(D.themes[id]));
    state.kinds.forEach((id) => parts.push(KIND_LABEL[id]));
    if (state.q) parts.push('คำค้น "' + el.q.value.trim() + '"');
    return parts;
  }

  function saveAllBtn(base) {
    const allSaved = base.length > 0 && base.every((e) => state.mine.includes(e.id));
    return `<button type="button" class="btn" data-action="save-all" ${allSaved || !base.length ? 'disabled' : ''}>${allSaved ? 'อยู่ใน Journey ครบแล้ว' : 'เก็บทั้งหมดเข้า Journey'}</button>`;
  }

  function metaHTML(base) {
    const span = spanYears(base.slice().sort(byYear));
    const unit = countryFull() ? 'รายการ' : 'เหตุการณ์';
    let kinds = '';
    if (countryFull()) {
      const kc = new Map();
      base.forEach((e) => kc.set(kindOf(e), (kc.get(kindOf(e)) || 0) + 1));
      kinds = KIND_ORDER.filter((k) => kc.has(k) && k !== 'hl').map((k) => `<span>${KIND_LABEL[k]} ${num(kc.get(k))}</span>`).join('');
    }
    return `<p class="intro-meta"><span>${num(base.length)} ${unit}</span>${span ? `<span>ช่วงเวลา ${num(span)} ปี</span>` : ''}${kinds}</p>`;
  }
  function jumpHTML(items) {
    const F = countryFull();
    if (!F || !F.periods.length) return '';
    const n = new Map();
    items.forEach((e) => { const p = periodOf(e, F); n.set(p, (n.get(p) || 0) + 1); });
    const opts = F.periods.filter((p) => n.has(p.id)).map((p) => `<option value="${p.id}">${esc(p.name)} (${num(n.get(p.id))})</option>`).join('');
    return opts ? `<label class="jump"><span>ไปที่ยุค</span><select data-jump="period"><option value="">เลือกยุค</option>${opts}</select></label>` : '';
  }

  function introHTML(items) {
    const p = currentPreset();
    const base = baseEvents();
    const cc = currentCountry();
    const first = `<button type="button" class="btn btn-primary" data-action="start" ${items.length ? '' : 'disabled'}>เปิดเหตุการณ์แรก</button>`;
    if (cc) {
      if (!base.length) return '';
      return `<header class="intro"><h1>ประวัติศาสตร์${esc(cc.th)}</h1><p class="intro-sub">${esc(cc.en)}, ${esc(D.regions[cc.r])}</p>${metaHTML(base)}
        <div class="intro-actions">${first}${saveAllBtn(base)}<button type="button" class="btn" data-action="open-map">ดูบนแผนที่</button>${jumpHTML(items)}</div></header>`;
    }
    if (p) {
      return `<header class="intro"><h1>${esc(p.name)}</h1><p class="intro-sub">${esc(p.desc)}</p>${metaHTML(base)}
        <div class="intro-actions">${first}${saveAllBtn(base)}</div></header>`;
    }
    if (state.journey === 'mine' && state.mine.length) {
      return `<header class="intro"><h1>Journey ของฉัน</h1>${metaHTML(base)}
        <div class="intro-actions">${first}<button type="button" class="btn" data-action="share">คัดลอกลิงก์ Journey</button><span class="share-status" role="status">${esc(state.shareMsg)}</span></div></header>`;
    }
    if (state.journey === 'shared') {
      return `<header class="intro"><h1>Journey ที่ได้รับ</h1>${metaHTML(base)}
        <div class="intro-actions">${first}<button type="button" class="btn" data-action="adopt">เพิ่มเข้า Journey ของฉัน</button></div></header>`;
    }
    return '';
  }

  function emptyHTML() {
    const cc = currentCountry();
    if (cc && !baseEvents().length) {
      return `<div class="empty"><h2>ยังไม่มีเหตุการณ์ของ${esc(cc.th)}</h2>
        <button type="button" class="btn btn-primary" data-action="open-map">เลือกประเทศอื่นจากแผนที่</button></div>`;
    }
    if (state.journey === 'mine' && !state.mine.length) {
      return `<div class="empty"><h2>Journey ของคุณยังว่าง</h2><p>เหตุการณ์ที่กดเก็บจากหน้ารายละเอียดจะเรียงตามเวลาอยู่ที่นี่</p>
        <button type="button" class="btn btn-primary" data-action="tab" data-id="list">ไปที่เส้นเวลา</button></div>`;
    }
    return `<div class="empty"><h2>ไม่พบเหตุการณ์ที่ตรงกับตัวกรอง</h2>
      <button type="button" class="btn btn-primary" data-action="clear-all">ล้างตัวกรอง</button></div>`;
  }

  function placeText(e) {
    const c = e.countries;
    if (!c.length) return D.regions[e.region];
    if (c.length <= 3) return c.map(cName).join(', ');
    return c.slice(0, 2).map(cName).join(', ') + ' และอีก ' + (c.length - 2) + ' ประเทศ';
  }

  function metaParts(e) {
    if (e.ruler) return [e.ruler.sel ? e.ruler.state : e.ruler.state + (e.ruler.office ? ' คนที่ ' : ' องค์ที่ ') + e.ruler.n + (e.ruler.office ? '' : ' จาก ' + e.ruler.total), reignYears(e)].filter(Boolean);
    if (e.kind === 'ruler') return [KIND_LABEL.ruler, placeText(e)];
    if (e.kind) return [KIND_LABEL[e.kind], placeText(e)];
    return [placeText(e), e.themes.map((t) => D.themes[t]).join(', ')];
  }

  function itemHTML(e) {
    const saved = state.mine.includes(e.id);
    return `<li><button type="button" class="ev" data-action="select" data-id="${e.id}" aria-current="${state.sel === e.id}">
      <span class="ev-year">${tightYear(primaryYear(e))}<small>${tightYear(secondaryYear(e))}</small></span>
      <span class="ev-rail" aria-hidden="true"><span class="ev-dot"></span></span>
      <span class="ev-main">
        <span class="ev-title">${esc(e.title)}${saved ? '<span class="saved">ใน Journey</span>' : ''}</span>
        <span class="ev-meta">${metaParts(e).map((x) => `<span>${esc(x)}</span>`).join('')}</span>
        <span class="ev-sum">${esc(e.summary)}</span>
      </span></button></li>`;
  }

  function renderList(items) {
    const fc = filterCount();
    const parts = scopeParts();
    let html = `<div class="list-head">
      <span class="list-count">${num(items.length)} ${countryFull() ? 'รายการ' : 'เหตุการณ์'}</span>
      <span class="list-scope">${esc(parts.join(', '))}</span>
      ${fc ? '<button type="button" class="link-btn" data-action="clear-all">ล้างตัวกรอง</button>' : ''}
      <button type="button" class="btn filter-toggle" data-action="toggle-filters" aria-expanded="${document.body.classList.contains('filters-open')}">ตัวกรอง${fc ? ' (' + fc + ')' : ''}</button>
    </div>`;
    if (state.view === 'map') { renderMapView(html); return; }
    html += introHTML(items);
    if (!items.length) { el.list.innerHTML = html + emptyHTML(); return; }
    const F = countryFull();
    const groups = F && F.periods.length
      ? F.periods.map((p) => {
        const it = BY_ID.get(p.item);
        return { id: p.id, name: p.name, range: it ? primaryYear(it) : '', items: items.filter((e) => periodOf(e, F) === p.id) };
      })
      : D.eras.map((era) => ({ id: era.id, name: era.name, range: era.range, items: items.filter((e) => eraOf(e.y).id === era.id) }));
    groups.forEach(({ id, name, range, items: group }) => {
      if (!group.length) return;
      html += `<div class="era-head" data-period="${id}"><h2>${esc(name)}</h2><span>${esc(range)}</span><span class="era-n">${num(group.length)} รายการ</span></div><ol class="tl">`;
      group.forEach((e, gi) => {
        if (gi > 0) html += `<li class="gap" aria-hidden="true"><span></span><span class="ev-rail"></span><span>${gapText(group[gi - 1], e)}</span></li>`;
        html += itemHTML(e);
      });
      html += '</ol>';
    });
    el.list.innerHTML = html;
  }

  /* ---------- render: map (MapLibre: ดาวเทียม/ภูมิประเทศ, 3D, ลูกโลก, พรมแดนตามปี) ---------- */
  const HAS_GL = !!(window.maplibregl && window.HISTORY_BORDERS);
  const H_YEARS = window.HISTORY_YEARS || [];
  // ต้องตรงกับ PAL ในสคริปต์สร้างไฟล์ data/history
  const PAL = ['#d1495b', '#edae49', '#00a6a6', '#3a86ff', '#8f2d56', '#6a994e', '#bc6c25', '#9b5de5', '#f15bb5', '#4ea8de', '#a7c957', '#e76f51'];
  const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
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
  if (window.maplibregl && maplibregl.addProtocol) {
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
    if (!MODERN) MODERN = { type: 'FeatureCollection', features: window.HISTORY_BORDERS.features.map((f) => ({ type: 'Feature', properties: { code: f.id }, geometry: f.geometry })) };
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

  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

  function buildStyle() {
    const accent = cssVar('--accent') || '#0b5d63';
    const attrEsri = 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, USGS, and the GIS User Community';
    return {
      version: 8,
      sources: {
        sat: { type: 'raster', tiles: [ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 18, attribution: attrEsri },
        terrain: { type: 'raster', tiles: [ESRI + 'World_Terrain_Base/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 9, attribution: attrEsri },
        ref: { type: 'raster', tiles: [ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 18 },
        dem: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: 'Elevation: Mapzen Terrain Tiles (AWS)' },
        satL: { type: 'raster', tiles: [LOCAL + 'sat/{z}/{x}/{y}'], tileSize: 512, maxzoom: 3, attribution: 'Imagery: NASA Blue Marble' },
        terL: { type: 'raster', tiles: [LOCAL + 'ter/{z}/{x}/{y}'], tileSize: 512, maxzoom: 3, attribution: 'Relief: NASA' },
        demL: { type: 'raster-dem', tiles: [LOCAL + 'dem/{z}/{x}/{y}'], encoding: 'terrarium', tileSize: 512, maxzoom: 2 },
        modern: { type: 'geojson', data: modernData(), promoteId: 'code', attribution: 'Borders: Natural Earth' },
        prov: { type: 'geojson', data: EMPTY_FC, attribution: 'Provinces: Natural Earth' },
        hist: { type: 'geojson', data: EMPTY_FC, attribution: 'Historical borders: <a href="https://github.com/aourednik/historical-basemaps" target="_blank" rel="noopener">historical-basemaps</a>' }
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
          'fill-color': accent,
          'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.45,
            ['match', ['coalesce', ['feature-state', 'l'], 0], 1, 0.22, 2, 0.36, 3, 0.5, 4, 0.64, 0]]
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
    const note = document.getElementById('mapnote');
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
  let mapCounts = new Map();
  function tipText(code) {
    const c = C_BY.get(code);
    return c ? `${c.th} (${c.en}) · ${mapCounts.get(code) || 0} เหตุการณ์ · เมืองหลวง ${c.cap ? c.cap[0] : '-'}` : code;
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
  function goCountry(code) {
    const b = document.createElement('button');
    b.dataset.action = 'country'; b.dataset.id = code; b.hidden = true;
    document.body.appendChild(b); b.click(); b.remove();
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
    const y = curYear();
    st.querySelector('#mtyear').textContent = histMode() ? yearText(y) : 'ปัจจุบัน';
    st.querySelector('#mtsub').textContent = LMAP.loading !== null ? 'กำลังโหลดพรมแดนปีนี้'
      : histMode() ? yearText(y, state.cal === 'ce' ? 'be' : 'ce')
      : 'พรมแดนปัจจุบัน';
    const play = st.querySelector('[data-action="map-play"]');
    play.innerHTML = LMAP.playing ? icon.pause : icon.play;
    play.setAttribute('aria-label', LMAP.playing ? 'หยุดเล่น' : 'เล่นไล่ตามปี');
    // คำอธิบายสี + เหตุการณ์ใกล้ปีนี้
    const d = histMode() ? (window.HISTORY_MAPS || {})[y] : null;
    st.querySelector('#mlegend').innerHTML = histMode()
      ? (d ? '<span class="mt-h">ดินแดนกว้างที่สุด</span>' + d.legend.map(([n, c]) => `<span class="lg"><i style="background:${c}"></i>${esc(n)}</span>`).join('') : '')
      : '<span class="mt-h">จำนวนเหตุการณ์</span><span class="lg lg-scale">น้อย<i data-l="1"></i><i data-l="2"></i><i data-l="3"></i><i data-l="4"></i>มาก</span>';
    const near = histMode() ? nearEvents(y) : [];
    st.querySelector('#mnear').innerHTML = near.length
      ? '<span class="mt-h">เหตุการณ์ช่วงนี้</span>' + near.map((e) => `<button type="button" class="mn-link" data-action="map-event" data-id="${e.id}"><b>${esc(e.y < 0 ? num(-e.y) + ' ปีก่อน ค.ศ.' : state.cal === 'ce' ? 'ค.ศ. ' + e.y : 'พ.ศ. ' + (e.y + 543))}</b>${esc(e.title)}</button>`).join('')
      : histMode() ? '<span class="mt-h">ยังไม่มีเหตุการณ์ช่วงนี้</span>'
      : '<span class="mt-h">มีเหตุการณ์มากที่สุด</span>' + [...mapCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
        .map(([code, n]) => `<button type="button" class="mn-link" data-action="country" data-id="${code}"><b>${n}</b>${esc(cName(code))}</button>`).join('');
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
      m.setPaintProperty('modern-fill', 'fill-opacity', ['case', ['boolean', ['feature-state', 'hover'], false], 0.45,
        ['match', ['coalesce', ['feature-state', 'l'], 0], 1, 0.22, 2, 0.36, 3, 0.5, 4, 0.64, 0]]);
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
  function togglePlay() {
    if (LMAP.playing) { clearInterval(LMAP.playing); LMAP.playing = null; syncTimeUI(); return; }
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
    const ticks = [[0, ''], [H_YEARS.indexOf(-1), 'ค.ศ. 1'], [H_YEARS.indexOf(1000), '1000'], [H_YEARS.indexOf(1500), '1500'], [H_YEARS.indexOf(1800), '1800', 'tk-wide'], [H_YEARS.indexOf(1900), '1900'], [H_YEARS.length, 'ปัจจุบัน']]
      .filter(([i]) => i >= 0);
    ticks[0][1] = yearText(H_YEARS[0], 'ce');
    LMAP.stage.innerHTML = `<div class="lmap"></div>
      <div class="map-top">
        <div class="map-search">
          <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="M13 13l4 4"/></svg>
          <input id="msq" type="search" autocomplete="off" placeholder="ค้นหาประเทศ เมือง หรืออาณาจักร" aria-label="ค้นหาบนแผนที่">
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
          <div class="mt-ticks" aria-hidden="true">${ticks.map(([i, t, cls]) => `<span class="${cls || ''}" style="left:${(i / H_YEARS.length) * 100}%">${t}</span>`).join('')}</div>
        </div>
        <div class="mt-legend" id="mlegend"></div>
        <div class="mt-near" id="mnear"></div>
      </div>`;
    LMAP.el = LMAP.stage.querySelector('.lmap');
    let m;
    try {
      m = new maplibregl.Map({
        container: LMAP.el, style: buildStyle(), center: [80, 18], zoom: 1.75, minZoom: 0.6, maxZoom: 16, maxPitch: 75,
        renderWorldCopies: false, attributionControl: { compact: true }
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
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    m.on('style.load', () => { try { m.setProjection({ type: LMAP.globe ? 'globe' : 'mercator' }); } catch (_) { /* ไม่รองรับ */ } });
    m.on('load', () => {
      LMAP.ready = true;
      const at = LMAP.stage.querySelector('.maplibregl-ctrl-attrib');
      if (at) at.classList.remove('maplibregl-compact-show'); // เก็บเครดิตเป็นปุ่ม i ไม่ให้บังแผนที่
      wireMapEvents();
      initCaps();
      updateMap();
      applyYear();
      if (LMAP.wantFallback) enterFallback();
      setTimeout(() => { if (!LMAP.okTiles) enterFallback(); }, 9000); // เผื่อเบราว์เซอร์บล็อกโดยไม่แจ้ง error
    });
    const range = LMAP.stage.querySelector('#mtrange');
    range.addEventListener('input', () => {
      if (LMAP.playing) { clearInterval(LMAP.playing); LMAP.playing = null; }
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
    const max = Math.max(1, ...mapCounts.values());
    COUNTRIES.forEach((c) => {
      const n = mapCounts.get(c.code) || 0;
      m.setFeatureState({ source: 'modern', id: c.code }, { l: n ? Math.min(4, Math.ceil((4 * n) / max)) : 0 });
    });
    const cur = currentCountry() ? currentCountry().code : '';
    m.setFilter('modern-cur', ['==', ['get', 'code'], cur]);
    if (cur && LMAP.focus !== cur) {
      LMAP.focus = cur;
      const b = countryBox(cur);
      if (b) m.fitBounds(b, { padding: 60, maxZoom: 5, duration: 0 });
    }
  }

  function renderMapView(headHTML) {
    mapCounts = countryCounts();
    if (!HAS_GL || !ensureMap()) { el.list.innerHTML = headHTML + mapHTML(); return; }
    el.list.innerHTML = headHTML + `<div class="map-wrap">
      <div class="map-slot" id="map-slot"></div>
      <p class="map-note" id="mapnote" ${LMAP.fallback ? '' : 'hidden'}>หน้านี้โหลดภาพจากเซิร์ฟเวอร์แผนที่ไม่ได้ จึงใช้ภาพดาวเทียม Blue Marble ของ NASA และข้อมูลความสูงที่เว็บเก็บไว้เอง ซึ่งละเอียดน้อยกว่า ภาพจะไม่คมเมื่อซูมใกล้</p>
      <p class="map-src">พรมแดนตามยุคดัดแปลงจาก historical-basemaps (GPL-3.0) บางพรมแดนเป็นค่าประมาณ</p>
      <h2 class="cg-title">ประเทศทั้งหมด</h2>
      <div class="cgrid">${countryGridHTML()}</div></div>`;
    document.getElementById('map-slot').appendChild(LMAP.stage);
    LMAP.map.resize();
    updateMap();
    syncTimeUI();
  }

  function countryGridHTML() {
    const counts = mapCounts;
    const cur = currentCountry() ? currentCountry().code : '';
    return Object.keys(D.regions).filter((r) => r !== 'glb').map((r) => {
      const cs = COUNTRIES.filter((c) => c.r === r).sort((a, b) => (counts.get(b.code) || 0) - (counts.get(a.code) || 0) || a.th.localeCompare(b.th, 'th'));
      return `<section class="cg"><h3>${D.regions[r]}</h3><ul class="cg-list">${cs.map((c) =>
        `<li><button type="button" class="cg-row" data-action="country" data-id="${c.code}" data-zero="${!counts.get(c.code)}" aria-current="${c.code === cur}"><span>${esc(c.th)}</span><span class="n">${counts.get(c.code) || 0}</span></button></li>`).join('')}</ul></section>`;
    }).join('');
  }

  function mapHTML() {
    const counts = countryCounts();
    const max = Math.max(1, ...counts.values());
    const lv = (n) => (n ? Math.min(4, Math.ceil((4 * n) / max)) : 0);
    const cur = currentCountry() ? currentCountry().code : '';
    const label = (c) => `${c.th} · ${counts.get(c.code) || 0} เหตุการณ์`;
    let svg = '';
    if (WORLD) {
      const shapes = Object.entries(WORLD.shapes).map(([code, d]) => {
        const c = C_BY.get(code);
        return `<path d="${d}" class="m-c" data-action="country" data-id="${code}" data-l="${lv(counts.get(code) || 0)}" data-cur="${code === cur}" data-tip="${esc(label(c))}"><title>${esc(label(c))}</title></path>`;
      }).join('');
      const dots = Object.entries(WORLD.dots).map(([code, [x, y]]) => {
        const c = C_BY.get(code);
        return `<circle cx="${x}" cy="${y}" r="3.2" class="m-c m-dot" data-action="country" data-id="${code}" data-l="${lv(counts.get(code) || 0)}" data-cur="${code === cur}" data-tip="${esc(label(c))}"><title>${esc(label(c))}</title></circle>`;
      }).join('');
      svg = `<svg class="map" viewBox="0 0 ${WORLD.w} ${WORLD.h}" role="img" aria-label="แผนที่โลก ระบายสีตามจำนวนเหตุการณ์ของแต่ละประเทศ">${shapes}${dots}</svg>`;
    }
    mapCounts = counts;
    return `<div class="map-wrap"><div class="map-box">${svg}</div>
      <h2 class="cg-title">ประเทศทั้งหมด</h2><div class="cgrid">${countryGridHTML()}</div></div>`;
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
      rows.push(['ประเภท', link(KIND_LABEL[e.kind], 'only', `data-key="kinds" data-id="${e.kind}"`)]);
    }
    if (F && e.kind !== 'dyn' && F.periods.length) {
      const p = F.pBy.get(periodOf(e, F));
      if (p && p.item) rows.push(['ยุค', link(p.name, 'goto', `data-id="${p.item}"`)]);
    }
    if (e.date && !e.ruler) rows.push(['วันที่ตามบันทึก', esc(e.date)]);
    return rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  }

  function renderDetail(items) {
    const e = BY_ID.get(state.sel);
    if (!e) {
      el.detail.innerHTML = '<div class="d-empty">ไม่มีเหตุการณ์ที่เลือก</div>';
      return;
    }
    const F = FULL[e.countries[0]];
    const era = F && F.periods.length ? { name: F.pBy.get(periodOf(e, F)).name } : eraOf(e.y);
    const idx = items.findIndex((x) => x.id === e.id);
    const prev = idx > 0 ? items[idx - 1] : null;
    const next = idx >= 0 && idx < items.length - 1 ? items[idx + 1] : null;
    const saved = state.mine.includes(e.id);
    const p = currentPreset();
    const cc = currentCountry();
    const whereRaw = p ? p.name : cc ? 'ประวัติศาสตร์' + cc.th : state.journey === 'mine' ? 'Journey ของฉัน' : state.journey === 'shared' ? 'Journey ที่ได้รับ' : 'เส้นเวลา';
    const where = whereRaw;

    const inList = /^[A-Za-z]/.test(where) ? ' ' + where : where;
    const placeLinks = e.countries.slice(0, 8).map((c) => `<button type="button" class="d-link" data-action="country" data-id="${c}">${esc(cName(c))}</button>`).join('');
    el.detail.innerHTML = `
      <div class="d-wrap">
        <button type="button" class="d-back" data-action="close-detail">${icon.left}กลับไปที่${esc(inList)}</button>
        <p class="d-kicker"><span>${era.name}</span><span>${idx >= 0 ? `ลำดับที่ ${idx + 1} จาก ${items.length} ใน${esc(inList)}` : 'อยู่นอกตัวกรองที่เลือก'}</span></p>
        <p class="d-year"><span>${esc(primaryYear(e))}</span><span class="d-year2">${esc(secondaryYear(e))}</span></p>
        <h2 class="d-title">${esc(e.title)}</h2>
        <dl class="d-facts">
          ${e.countries.length ? `<div><dt>ประเทศ</dt><dd>${placeLinks}</dd></div>` : ''}
          <div><dt>ภูมิภาค</dt><dd><button type="button" class="d-link" data-action="only" data-key="regions" data-id="${e.region}">${D.regions[e.region]}</button></dd></div>
          <div><dt>หัวข้อ</dt><dd>${e.themes.map((t) => `<button type="button" class="d-link" data-action="only" data-key="themes" data-id="${t}">${D.themes[t]}</button>`).join('')}</dd></div>
          ${factsHTML(e)}
        </dl>
        <p class="d-lead">${esc(e.summary)}</p>
        ${e.detail ? `<section class="d-sec"><h3>เกิดอะไรขึ้น</h3><p>${esc(e.detail)}</p></section>` : ''}
        ${e.why ? `<section class="d-why"><h3>ทำไมถึงสำคัญ</h3><p>${esc(e.why)}</p></section>` : ''}
        ${relSections(e).filter(([, list]) => list.length).map(([h, list]) => `<section class="d-sec"><h3>${h}</h3><ul class="rel">${list.map((r) => `<li><button type="button" data-action="goto" data-id="${r.id}"><span class="rel-y">${esc(primaryYear(r))}</span><span class="rel-t">${esc(r.title)}</span>${icon.right}</button></li>`).join('')}</ul></section>`).join('')}
        ${e.kind ? '<p class="d-src">ข้อมูลอ้างอิงจาก Wikipedia และ Wikidata ภายใต้สัญญาอนุญาต CC BY-SA 4.0</p>' : ''}
      </div>
      <div class="d-bar">
        <button type="button" class="btn save-btn" data-action="save" aria-pressed="${saved}">${saved ? 'อยู่ใน Journey แล้ว กดเพื่อเอาออก' : 'เก็บเข้า Journey'}</button>
        <button type="button" class="btn nav-btn" data-action="goto" data-id="${prev ? prev.id : ''}" ${prev ? '' : 'disabled'} aria-label="เหตุการณ์ก่อนหน้า${prev ? ': ' + esc(prev.title) : ''}" title="${prev ? esc(prev.title) : ''}">${icon.left}</button>
        <button type="button" class="btn nav-btn" data-action="goto" data-id="${next ? next.id : ''}" ${next ? '' : 'disabled'} aria-label="เหตุการณ์ถัดไป${next ? ': ' + esc(next.title) : ''}" title="${next ? esc(next.title) : ''}">${icon.right}</button>
      </div>`;
  }

  /* ---------- render all ---------- */
  function render(opts) {
    const items = visibleEvents();
    ensureSelection(items);
    renderNav();
    renderFilters();
    renderList(items);
    renderDetail(items);
    document.querySelectorAll('.seg button[data-cal]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cal === state.cal)));
    if (opts && opts.reveal) revealSelected();
    writeHash();
  }

  function revealSelected() {
    const node = el.list.querySelector(`.ev[data-id="${state.sel}"]`);
    if (node) node.scrollIntoView({ block: 'nearest' });
  }

  function select(id, opts) {
    if (!BY_ID.has(id)) return;
    const changed = state.sel !== id;
    const node = state.view === 'list' && el.list.querySelector(`.ev[data-id="${id}"]`);
    state.sel = id;
    if (node) {
      // รายการยาวหลายพันแถว: เปลี่ยนเฉพาะแถวที่เลือกกับแผงรายละเอียด ไม่วาดรายการใหม่ทั้งหมด
      el.list.querySelectorAll('.ev[aria-current="true"]').forEach((b) => b.setAttribute('aria-current', 'false'));
      node.setAttribute('aria-current', 'true');
      renderDetail(visibleEvents());
      writeHash();
      if (opts && opts.reveal) revealSelected();
    } else render({ reveal: opts && opts.reveal });
    if (changed) el.detail.scrollTop = 0;
    if (opts && opts.open && MOBILE.matches) openDetail();
  }

  /* ---------- mobile detail sheet ---------- */
  function openDetail() {
    if (document.body.classList.contains('detail-open')) return;
    document.body.classList.add('detail-open');
    history.pushState({ detail: true }, '', location.href);
  }
  function closeDetail(fromPop) {
    if (!document.body.classList.contains('detail-open')) return;
    document.body.classList.remove('detail-open');
    if (!fromPop && history.state && history.state.detail) history.back();
  }
  window.addEventListener('popstate', () => closeDetail(true));

  /* ---------- URL hash ---------- */
  function writeHash() {
    const p = new URLSearchParams();
    if (state.journey !== 'all' && state.journey !== 'shared') p.set('j', state.journey);
    if (state.view === 'map') p.set('v', 'map');
    if (state.view === 'map' && histMode()) p.set('my', String(curYear()));
    if (state.journey === 'shared') p.set('mine', state.shared.join(','));
    if (state.eras.size) p.set('era', [...state.eras].join(','));
    if (state.regions.size) p.set('r', [...state.regions].join(','));
    if (state.themes.size) p.set('t', [...state.themes].join(','));
    if (state.kinds.size) p.set('k', [...state.kinds].join(','));
    if (state.q) p.set('q', el.q.value.trim());
    if (state.sel) p.set('e', state.sel);
    const hash = p.toString();
    const url = location.pathname + location.search + (hash ? '#' + hash : '');
    history.replaceState(history.state, '', url);
  }

  function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    const list = (k, valid) => (p.get(k) || '').split(',').filter((x) => x && valid(x));
    const j = p.get('j');
    if (j && (j === 'mine' || D.journeys.some((x) => x.id === j) || (j.startsWith('c:') && C_BY.has(j.slice(2))))) state.journey = j;
    if (p.get('v') === 'map') state.view = 'map';
    const my = H_YEARS.indexOf(Number(p.get('my')));
    if (p.has('my') && my >= 0) LMAP.yearIdx = my;
    const shared = list('mine', (id) => BY_ID.has(id));
    if (shared.length) {
      if (shared.join() === state.mine.join()) state.journey = 'mine';
      else { state.shared = shared; state.journey = 'shared'; }
    }
    list('era', (x) => ERA_BY_ID.has(x)).forEach((x) => state.eras.add(x));
    list('r', (x) => x in D.regions).forEach((x) => state.regions.add(x));
    list('t', (x) => x in D.themes).forEach((x) => state.themes.add(x));
    list('k', (x) => x in KIND_LABEL).forEach((x) => state.kinds.add(x));
    const q = p.get('q');
    if (q) { el.q.value = q; state.q = q.trim().toLowerCase(); }
    const e = p.get('e');
    if (e && BY_ID.has(e)) state.sel = e;
  }

  /* ---------- actions ---------- */
  function toggleSet(set, id) { set.has(id) ? set.delete(id) : set.add(id); }

  function commitMine() {
    state.mine = [...new Set(state.mine)].filter((id) => BY_ID.has(id)).sort((a, b) => BY_ID.get(a).y - BY_ID.get(b).y);
    writeStore();
  }

  function toggleSave(id) {
    const i = state.mine.indexOf(id);
    if (i >= 0) state.mine.splice(i, 1);
    else state.mine.push(id);
    commitMine();
  }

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
    state.shareMsg = ok ? 'คัดลอกแล้ว' : 'คัดลอกไม่สำเร็จ';
    render();
    clearTimeout(share.t);
    share.t = setTimeout(() => { state.shareMsg = ''; render(); }, 2400);
  }

  function step(dir) {
    const items = visibleEvents();
    if (!items.length) return;
    const i = items.findIndex((e) => e.id === state.sel);
    const n = items[Math.min(items.length - 1, Math.max(0, (i < 0 ? 0 : i + dir)))];
    if (n) select(n.id, { reveal: true });
  }

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-action]');
    if (!t || t.disabled) return;
    const { action, id, key } = t.dataset;
    switch (action) {
      case 'home':
        ev.preventDefault();
        state.journey = 'all'; state.eras.clear(); state.regions.clear(); state.themes.clear(); state.kinds.clear();
        state.q = ''; el.q.value = ''; state.sel = null;
        el.list.scrollTop = 0; render(); break;
      case 'tab':
        if (isFull()) exitFull();
        if (id === 'map') state.view = 'map';
        else if (id === 'mine') { state.view = 'list'; if (state.journey !== 'shared') state.journey = 'mine'; }
        else { state.view = 'list'; if (state.journey === 'mine' || state.journey === 'shared') state.journey = 'all'; }
        state.sel = null; state.shareMsg = ''; document.body.classList.remove('filters-open'); closeDetail();
        el.list.scrollTop = 0; render(); break;
      case 'journey':
        state.journey = id; state.view = 'list'; state.sel = null; state.shareMsg = ''; state.kinds.clear();
        el.list.scrollTop = 0; render(); break;
      case 'country':
        if (isFull()) exitFull();
        state.journey = 'c:' + id; state.view = 'list'; state.sel = null; state.kinds.clear();
        state.cq = ''; if (el.cq) el.cq.value = '';
        document.body.classList.remove('filters-open'); closeDetail();
        loadFull([id], () => { el.list.scrollTop = 0; render(); }); break;
      case 'open-map':
        state.view = 'map'; document.body.classList.remove('filters-open'); closeDetail();
        el.list.scrollTop = 0; render(); break;
      case 'map-layer': setLayer(id); break;
      case 'map-full': toggleFull(); break;
      case 'map-3d': toggle3d(); break;
      case 'map-globe': toggleGlobe(); break;
      case 'map-play': togglePlay(); break;
      case 'map-step':
        if (LMAP.playing) { clearInterval(LMAP.playing); LMAP.playing = null; }
        setYearIdx(LMAP.yearIdx + Number(id)); break;
      case 'map-pick': pickResult(t.dataset.t, id); break;
      case 'map-event':
        if (isFull()) exitFull();
        select(id, { open: true }); break;
      case 'facet': toggleSet(state[key], id); el.list.scrollTop = 0; render(); break;
      case 'clear-facet': state[key].clear(); el.list.scrollTop = 0; render(); break;
      case 'only':
        state[key].clear(); state[key].add(id);
        closeDetail(); el.list.scrollTop = 0; render({ reveal: true }); break;
      case 'clear-all':
        state.eras.clear(); state.regions.clear(); state.themes.clear(); state.kinds.clear(); state.q = ''; el.q.value = '';
        render({ reveal: true }); break;
      case 'select': select(id, { open: true }); break;
      case 'goto':
        if (!visibleEvents().some((e) => e.id === id)) {
          // เหตุการณ์ที่เชื่อมโยงอาจอยู่นอกเส้นทาง/ตัวกรองปัจจุบัน: เปิดในบริบทของมัน (ประเทศของรายการละเอียด หรือเส้นเวลารวม)
          const target = BY_ID.get(id);
          const code = target && target.kind && target.countries[0];
          state.journey = code && FULL[code] ? 'c:' + code : 'all';
          state.eras.clear(); state.regions.clear(); state.themes.clear(); state.kinds.clear(); state.q = ''; el.q.value = '';
        }
        select(id, { reveal: true }); break;
      case 'start': {
        const items = visibleEvents();
        if (items.length) select(items[0].id, { reveal: true, open: true });
        break;
      }
      case 'save': toggleSave(state.sel); render(); break;
      case 'save-all': {
        state.mine.push(...baseEvents().map((e) => e.id)); commitMine();
        render(); break;
      }
      case 'adopt':
        state.mine.push(...state.shared); commitMine();
        state.shared = []; state.journey = 'mine'; render(); break;
      case 'share': share(); break;
      case 'toggle-filters': document.body.classList.toggle('filters-open'); render(); break;
      case 'close-detail': closeDetail(); break;
    }
  });

  document.addEventListener('change', (ev) => {
    const sel = ev.target.closest('select[data-jump="period"]');
    if (!sel || !sel.value) return;
    const head = el.list.querySelector(`.era-head[data-period="${sel.value}"]`);
    if (head) {
      const first = head.nextElementSibling && head.nextElementSibling.querySelector('.ev');
      head.scrollIntoView({ block: 'start' });
      if (first) select(first.dataset.id);
    }
    sel.value = '';
  });

  document.querySelectorAll('.seg button[data-cal]').forEach((b) => b.addEventListener('click', () => {
    state.cal = b.dataset.cal; writeStore(); render();
  }));


  let qTimer;
  el.q.addEventListener('input', () => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => {
      state.q = el.q.value.trim().toLowerCase(); el.list.scrollTop = 0;
      if (state.q.length >= 2) loadFull(Object.keys(FULL_INDEX), render); else render();
    }, 120);
  });

  document.addEventListener('keydown', (ev) => {
    const typing = ev.target.matches('input, textarea');
    if (typing) {
      if (ev.key === 'Escape') { el.q.value = ''; state.q = ''; el.q.blur(); render(); }
      if (ev.key === 'Enter') { el.q.blur(); revealSelected(); }
      return;
    }
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    switch (ev.key) {
      case '/': ev.preventDefault(); el.q.focus(); el.q.select(); break;
      case 'ArrowDown': case 'j': ev.preventDefault(); step(1); break;
      case 'ArrowUp': case 'k': ev.preventDefault(); step(-1); break;
      case 's': case 'S': case 'ห': if (state.sel) { toggleSave(state.sel); render(); } break;
      case 'Escape': if (isFull()) exitFull(); else closeDetail(); break;
      case 'f': case 'F': case 'ด': if (state.view === 'map' && LMAP.stage) toggleFull(); break;
    }
  });

  /* ---------- start ---------- */
  initFilters();
  // โหลดเนื้อหาละเอียดที่ลิงก์หรือ Journey อ้างถึงก่อนอ่าน hash เพื่อให้รหัสรายการตรวจสอบได้
  (function boot() {
    const p = new URLSearchParams(location.hash.slice(1));
    const need = new Set();
    const j = p.get('j') || '';
    if (j.startsWith('c:') && FULL_INDEX[j.slice(2)]) need.add(j.slice(2));
    [...state.mine, p.get('e') || '', ...(p.get('mine') || '').split(',')].forEach((id) => { const c = fullCodeOf(id); if (c) need.add(c); });
    if (p.get('q')) Object.keys(FULL_INDEX).forEach((c) => need.add(c));
    loadFull([...need], () => {
      state.mine = state.mine.filter((id) => BY_ID.has(id));
      readHash();
      render({ reveal: true });
    });
  })();
})();
