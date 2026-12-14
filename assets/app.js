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
    q: $('#q'), journeys: $('#journeys'), eras: $('#eras'),
    filters: $('#filters'), list: $('#list'), detail: $('#detail')
  };

  /* ---------- storage ---------- */
  function readStore() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (_) { return {}; }
  }
  function writeStore() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ cal: state.cal, mine: state.mine, layer: LMAP.layer })); } catch (_) { /* private mode */ }
  }

  const stored = readStore();
  const state = {
    cal: stored.cal === 'be' ? 'be' : 'ce',
    mine: Array.isArray(stored.mine) ? stored.mine.filter((id) => BY_ID.has(id)) : [],
    journey: 'all',            // all | <preset id> | mine | shared | c:<รหัสประเทศ>
    view: 'list',              // list | map
    cq: '',
    shared: [],
    eras: new Set(), regions: new Set(), themes: new Set(),
    q: '', sel: null, shareMsg: ''
  };

  /* ---------- helpers ---------- */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => n.toLocaleString('en-US');
  const eraOf = (y) => D.eras.find((x) => y >= x.from && y <= x.to);
  const byYear = (a, b) => a.y - b.y;

  function ceLabel(e) { return e.label || 'ค.ศ. ' + e.y; }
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

  const HAY = new Map(EVENTS.map((e) => [e.id, [
    e.title, e.summary, e.detail, e.why, D.regions[e.region],
    e.countries.map((c) => cName(c) + ' ' + C_BY.get(c).en).join(' '),
    e.aka || '',
    e.themes.map((t) => D.themes[t]).join(' '),
    ceLabel(e), beLabel(e), String(e.y), String(e.y + 543)
  ].join(' ')]).map(([id, text]) => {
    // เติมคำสะกดภาษาไทยของชื่อภาษาอังกฤษ เพื่อให้ค้นด้วยภาษาไทยได้
    const extra = Object.entries(D.aliases || {}).filter(([en]) => text.includes(en)).flatMap(([, th]) => th);
    return [id, (text + ' ' + extra.join(' ')).toLowerCase()];
  }));

  const icon = {
    left: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>',
    right: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>',
    link: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 9.5l3-3M7 4.5l1-1a2.8 2.8 0 014 4l-1 1M9 11.5l-1 1a2.8 2.8 0 01-4-4l1-1"/></svg>',
    plus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>',
    check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7"/></svg>',
    expand: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/></svg>',
    shrink: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5"/></svg>',
    pin: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14s4.5-4.2 4.5-7.5a4.5 4.5 0 00-9 0C3.5 9.8 8 14 8 14z"/><circle cx="8" cy="6.5" r="1.6"/></svg>',
    filter: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M4.5 8h7M7 12h2"/></svg>'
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
    else if (currentCountry()) return countryEvents(currentCountry().code);
    if (!ids) return EVENTS;
    return ids.map((id) => BY_ID.get(id)).filter(Boolean).sort(byYear);
  }

  function matches(e, skip) {
    if (skip !== 'era' && state.eras.size && !state.eras.has(eraOf(e.y).id)) return false;
    if (skip !== 'region' && state.regions.size && !state.regions.has(e.region)) return false;
    if (skip !== 'theme' && state.themes.size && !e.themes.some((t) => state.themes.has(t))) return false;
    if (state.q && !HAY.get(e.id).includes(state.q)) return false;
    return true;
  }

  function visibleEvents() { return baseEvents().filter((e) => matches(e)); }
  const filterCount = () => state.eras.size + state.regions.size + state.themes.size + (state.q ? 1 : 0);

  function ensureSelection(items) {
    if (!items.some((e) => e.id === state.sel)) state.sel = items.length ? items[0].id : null;
  }

  /* ---------- render: journeys row ---------- */
  function renderJourneys() {
    const chip = (id, name, n) =>
      `<button type="button" class="chip" data-action="journey" data-id="${id}" aria-pressed="${state.journey === id}">${esc(name)}<span class="n">${n}</span></button>`;
    let html = '<span class="jr-label">เส้นทาง</span>';
    html += chip('all', 'ทั้งหมด', EVENTS.length);
    D.journeys.forEach((j) => { html += chip(j.id, j.name, j.ids.length); });
    html += '<span class="jr-sep" aria-hidden="true"></span>';
    html += chip('mine', 'Journey ของฉัน', state.mine.length);
    if (state.shared.length) html += chip('shared', 'ที่แชร์มา', state.shared.length);
    const cc = currentCountry();
    html += '<span class="jr-sep" aria-hidden="true"></span>';
    if (cc) html += chip(state.journey, 'ประเทศ: ' + cc.th, countryEvents(cc.code).length);
    html += `<button type="button" class="chip" data-action="open-map" aria-pressed="${state.view === 'map'}">${icon.pin}เลือกดูรายประเทศ</button>`;
    el.journeys.innerHTML = html;
  }

  /* ---------- render: era ribbon ---------- */
  const ERA_WEIGHT = new Map(D.eras.map((x) => [x.id, Math.max(EVENTS.filter((e) => eraOf(e.y).id === x.id).length, 4)]));

  function renderEras() {
    const base = baseEvents().filter((e) => matches(e, 'era'));
    el.eras.innerHTML = D.eras.map((x) => {
      const n = base.filter((e) => eraOf(e.y).id === x.id).length;
      return `<button type="button" class="era" style="--w:${ERA_WEIGHT.get(x.id)}" data-action="era" data-id="${x.id}" aria-pressed="${state.eras.has(x.id)}" data-empty="${n === 0}">
        <span class="era-name">${x.name}</span><span class="era-meta">${x.range} · ${n}</span></button>`;
    }).join('');
  }

  /* ---------- render: filters ---------- */
  function countryCounts() {
    const m = new Map();
    EVENTS.forEach((e) => { if (matches(e)) e.countries.forEach((c) => m.set(c, (m.get(c) || 0) + 1)); });
    return m;
  }

  function initFilters() {
    el.filters.innerHTML = `<div class="f-group"><h2 class="f-title"><label for="cq">ประเทศ</label><button type="button" class="link-btn" data-action="open-map">ดูแผนที่</button></h2>
      <input id="cq" class="f-search" type="search" autocomplete="off" placeholder="พิมพ์ชื่อประเทศ ไทยหรืออังกฤษ">
      <div id="cres" class="cres"></div></div><div id="fdyn"></div>`;
    el.cq = $('#cq'); el.cres = $('#cres'); el.fdyn = $('#fdyn');
    el.cq.addEventListener('input', () => { state.cq = el.cq.value.trim().toLowerCase(); renderCountryResults(); });
    el.cq.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { const first = el.cres.querySelector('[data-action="country"]'); if (first) first.click(); }
    });
  }

  function renderCountryResults() {
    const counts = countryCounts();
    const q = state.cq;
    let list = COUNTRIES.filter((c) => !q || c.th.toLowerCase().includes(q) || c.en.toLowerCase().includes(q) || c.code.toLowerCase() === q);
    list = list.sort((a, b) => (counts.get(b.code) || 0) - (counts.get(a.code) || 0) || a.th.localeCompare(b.th, 'th')).slice(0, q ? 8 : 5);
    el.cres.innerHTML = (q ? '' : '<div class="cres-note">มีเหตุการณ์มากที่สุด</div>') + (list.length
      ? list.map((c) => `<button type="button" class="f-opt c-opt" data-action="country" data-id="${c.code}" aria-pressed="${state.journey === 'c:' + c.code}" data-zero="${!counts.get(c.code)}">
          <span class="c-code" aria-hidden="true">${c.code}</span><span>${esc(c.th)}<small>${esc(c.en)}</small></span><span class="n">${counts.get(c.code) || 0}</span></button>`).join('')
      : '<div class="cres-note">ไม่พบประเทศที่ตรงกับคำค้น</div>');
  }

  function renderFilters() {
    renderCountryResults();
    const base = baseEvents();
    const group = (key, title, dict, countFn) => {
      const set = state[key];
      const opts = Object.keys(dict).map((k) => {
        const n = countFn(k);
        return `<button type="button" class="f-opt" data-action="facet" data-key="${key}" data-id="${k}" aria-pressed="${set.has(k)}" data-zero="${n === 0}">
          <span class="f-box" aria-hidden="true"></span><span>${dict[k]}</span><span class="n">${n}</span></button>`;
      }).join('');
      return `<div class="f-group"><h2 class="f-title">${title}<button type="button" class="link-btn" data-action="clear-facet" data-key="${key}" ${set.size ? '' : 'hidden'}>ล้าง</button></h2>${opts}</div>`;
    };
    const rBase = base.filter((e) => matches(e, 'region'));
    const tBase = base.filter((e) => matches(e, 'theme'));
    el.fdyn.innerHTML =
      group('regions', 'ภูมิภาค', D.regions, (k) => rBase.filter((e) => e.region === k).length) +
      group('themes', 'หัวข้อ', D.themes, (k) => tBase.filter((e) => e.themes.includes(k)).length) +
      `<p class="f-note"><kbd>↑</kbd> <kbd>↓</kbd> เลื่อนเหตุการณ์<br><kbd>/</kbd> ค้นหา &nbsp; <kbd>S</kbd> เก็บเข้า Journey</p>`;
  }

  /* ---------- render: list ---------- */
  function spanText(items) {
    if (items.length < 2) return '';
    return 'ครอบคลุม ' + num(yearsBetween(items[0], items[items.length - 1])) + ' ปี';
  }

  function scopeText() {
    const parts = [];
    state.eras.forEach((id) => parts.push(ERA_BY_ID.get(id).name));
    state.regions.forEach((id) => parts.push(D.regions[id]));
    state.themes.forEach((id) => parts.push(D.themes[id]));
    if (state.q) parts.push('"' + el.q.value.trim() + '"');
    return parts.join(' · ');
  }

  function saveAllBtn(base, label) {
    const allSaved = base.length > 0 && base.every((e) => state.mine.includes(e.id));
    return `<button type="button" class="btn" data-action="save-all" ${allSaved || !base.length ? 'disabled' : ''}>${allSaved ? icon.check + 'อยู่ใน Journey แล้ว' : icon.plus + label}</button>`;
  }

  function introHTML(items) {
    const p = currentPreset();
    const base = baseEvents();
    const cc = currentCountry();
    if (cc) {
      return `<div class="intro"><div class="intro-kicker">${esc(D.regions[cc.r])}</div><h1>ประวัติศาสตร์${esc(cc.th)} <span class="h1-en">${esc(cc.en)}</span></h1>
        <div class="intro-meta"><span>${base.length} เหตุการณ์</span><span>${spanText(base)}</span></div>
        <div class="intro-actions">
          <button type="button" class="btn btn-primary" data-action="start" ${items.length ? '' : 'disabled'}>เริ่มที่จุดแรก${icon.right}</button>
          ${saveAllBtn(base, 'เก็บทั้งหมดเข้า Journey')}
          <button type="button" class="btn" data-action="open-map">${icon.pin}ประเทศอื่น</button>
        </div></div>`;
    }
    if (p) {
      return `<div class="intro"><div class="intro-kicker">เส้นทางสำเร็จรูป</div><h1>${esc(p.name)}</h1><p>${esc(p.desc)}</p>
        <div class="intro-meta"><span>${base.length} จุดหมาย</span><span>${spanText(base)}</span></div>
        <div class="intro-actions">
          <button type="button" class="btn btn-primary" data-action="start" ${items.length ? '' : 'disabled'}>เริ่มที่จุดแรก${icon.right}</button>
          ${saveAllBtn(base, 'เก็บทั้งเส้นทาง')}
        </div></div>`;
    }
    if (state.journey === 'mine' && state.mine.length) {
      return `<div class="intro"><div class="intro-kicker">Journey ของฉัน</div><h1>เส้นทางที่คุณเลือกเอง</h1><p>เรียงตามเวลาให้อัตโนมัติ เพิ่มหรือเอาออกได้จากหน้ารายละเอียดของแต่ละเหตุการณ์</p>
        <div class="intro-meta"><span>${base.length} จุดหมาย</span><span>${spanText(base)}</span></div>
        <div class="intro-actions">
          <button type="button" class="btn btn-primary" data-action="start" ${items.length ? '' : 'disabled'}>เริ่มที่จุดแรก${icon.right}</button>
          <button type="button" class="btn" data-action="share">${icon.link}คัดลอกลิงก์แชร์</button>
          <span class="share-status" role="status">${esc(state.shareMsg)}</span>
        </div></div>`;
    }
    if (state.journey === 'shared') {
      return `<div class="intro"><div class="intro-kicker">Journey ที่แชร์มา</div><h1>เส้นทางจากลิงก์ที่คุณเปิด</h1><p>ดูได้ทันที และเก็บรวมเข้า Journey ของคุณได้ในคลิกเดียว</p>
        <div class="intro-meta"><span>${base.length} จุดหมาย</span><span>${spanText(base)}</span></div>
        <div class="intro-actions">
          <button type="button" class="btn btn-primary" data-action="start" ${items.length ? '' : 'disabled'}>เริ่มที่จุดแรก${icon.right}</button>
          <button type="button" class="btn" data-action="adopt">${icon.plus}เก็บเข้า Journey ของฉัน</button>
        </div></div>`;
    }
    if (state.journey === 'all' && !filterCount()) {
      return `<div class="intro"><div class="intro-kicker">ประวัติศาสตร์โลกในเส้นเดียว</div><h1>${num(yearsBetween(EVENTS[0], EVENTS[EVENTS.length - 1]))} ปี จากอักษรรูปลิ่มถึงยุค AI</h1>
        <p>เลือกเส้นทางด้านบนเพื่อเดินตามเรื่อง เลือกดูทีละประเทศจากแผนที่ หรือกรองตามยุค ภูมิภาค และหัวข้อ แล้วเก็บเหตุการณ์ที่สนใจเป็นเส้นทางของคุณเอง</p>
        <div class="intro-meta"><span>${num(EVENTS.length)} เหตุการณ์</span><span>${new Set(EVENTS.flatMap((e) => e.countries)).size} จาก ${COUNTRIES.length} ประเทศ</span></div></div>`;
    }
    return '';
  }

  function emptyHTML() {
    const cc = currentCountry();
    if (cc && !baseEvents().length) {
      return `<div class="empty"><h2>ยังไม่มีเหตุการณ์ของ${esc(cc.th)}</h2><p>เนื้อหาของประเทศนี้อยู่ในคิวเพิ่มรอบถัดไป ระหว่างนี้เลือกดูประเทศอื่นจากแผนที่ได้</p>
        <button type="button" class="btn btn-primary" data-action="open-map">${icon.pin}เปิดแผนที่</button></div>`;
    }
    if (state.journey === 'mine' && !state.mine.length) {
      return `<div class="empty"><h2>Journey ของคุณยังว่างอยู่</h2><p>เปิดเหตุการณ์ที่สนใจแล้วกด "เก็บเข้า Journey" ระบบจะเรียงตามเวลาให้เอง หรือเริ่มจากเส้นทางสำเร็จรูปแล้วกด "เก็บทั้งเส้นทาง"</p>
        <button type="button" class="btn btn-primary" data-action="journey" data-id="all">ไปที่เส้นเวลาทั้งหมด</button></div>`;
    }
    return `<div class="empty"><h2>ไม่พบเหตุการณ์ที่ตรงกับตัวกรอง</h2><p>ลองเอาตัวกรองบางตัวออก หรือค้นด้วยคำที่กว้างขึ้น</p>
      <button type="button" class="btn btn-primary" data-action="clear-all">ล้างตัวกรองทั้งหมด</button></div>`;
  }

  function placeText(e) {
    const c = e.countries;
    if (!c.length) return D.regions[e.region];
    if (c.length <= 3) return c.map(cName).join(', ');
    return c.slice(0, 2).map(cName).join(', ') + ' และอีก ' + (c.length - 2) + ' ประเทศ';
  }

  function itemHTML(e, i, numbered) {
    const saved = state.mine.includes(e.id);
    const meta = placeText(e) + ' · ' + e.themes.map((t) => D.themes[t]).join(', ');
    return `<li><button type="button" class="ev" data-action="select" data-id="${e.id}" aria-current="${state.sel === e.id}">
      <span class="ev-year">${tightYear(primaryYear(e))}<small>${tightYear(secondaryYear(e))}</small></span>
      <span class="ev-rail" aria-hidden="true"><span class="ev-dot"></span></span>
      <span class="ev-main">
        <span class="ev-title">${numbered ? `<span class="ev-num">${String(i + 1).padStart(2, '0')}</span>` : ''}${esc(e.title)}${saved ? '<span class="saved" title="อยู่ใน Journey ของฉัน"></span>' : ''}</span>
        <span class="ev-meta">${esc(meta)}</span>
        <span class="ev-sum">${esc(e.summary)}</span>
      </span></button></li>`;
  }

  function renderList(items) {
    const fc = filterCount();
    let html = `<div class="list-head">
      <span class="list-count">${items.length} เหตุการณ์</span>
      <span class="list-scope">${esc(scopeText())}</span>
      ${fc ? '<button type="button" class="link-btn" data-action="clear-all">ล้างตัวกรอง</button>' : ''}
      <div class="seg seg-sm" role="group" aria-label="มุมมอง">
        <button type="button" data-action="view" data-id="list" aria-pressed="${state.view === 'list'}">เส้นเวลา</button>
        <button type="button" data-action="view" data-id="map" aria-pressed="${state.view === 'map'}">แผนที่</button>
      </div>
      <button type="button" class="btn filter-toggle" data-action="toggle-filters" aria-expanded="${document.body.classList.contains('filters-open')}">${icon.filter}ตัวกรอง${fc ? ' · ' + fc : ''}</button>
    </div>`;
    if (state.view === 'map') { renderMapView(html); return; }
    html += introHTML(items);

    if (!items.length) {
      el.list.innerHTML = html + emptyHTML();
      return;
    }

    const numbered = state.journey !== 'all' && !currentCountry();
    let idx = 0;
    D.eras.forEach((era) => {
      const group = items.filter((e) => eraOf(e.y).id === era.id);
      if (!group.length) return;
      html += `<div class="era-head"><h2>${era.name}</h2><span>${era.range}</span></div><ol class="tl">`;
      group.forEach((e, gi) => {
        if (gi > 0) {
          html += `<li class="gap" aria-hidden="true"><span></span><span class="ev-rail"></span><span>${gapText(group[gi - 1], e)}</span></li>`;
        }
        html += itemHTML(e, idx++, numbered);
      });
      html += '</ol>';
    });
    el.list.innerHTML = html;
  }

  /* ---------- render: map (Leaflet + ภาพดาวเทียม/ภูมิประเทศ) ---------- */
  const HAS_LEAFLET = !!(window.L && window.HISTORY_BORDERS);
  const LMAP = { el: null, map: null, geo: null, tiles: null, labels: null, caps: null, fallback: false, loaded: false, errors: 0, focus: '',
    layer: stored.layer === 'terrain' ? 'terrain' : 'sat' };
  const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  const TILE_SRC = {
    sat: { url: ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', opt: { maxZoom: 18, attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community' } },
    terrain: { url: ESRI + 'World_Terrain_Base/MapServer/tile/{z}/{y}/{x}', opt: { maxNativeZoom: 9, maxZoom: 18, attribution: 'Tiles &copy; Esri &mdash; Source: USGS, Esri, TANA, DeLorme, and NPS' } }
  };
  const WORLD_BOUNDS = [[-72, -180], [84, 180]];
  // ซูมออกได้สุดแค่ระดับที่โลกยังเต็มกรอบ ไม่ให้เห็นขอบว่างหรือโลกซ้ำ
  function fitMinZoom() {
    const m = LMAP.map; if (!m) return;
    m.invalidateSize();
    const z = Math.max(1, Math.ceil(m.getBoundsZoom(WORLD_BOUNDS, true)));
    m.setMinZoom(z);
    if (m.getZoom() < z) m.setZoom(z);
  }
  window.addEventListener('resize', () => { if (LMAP.map && LMAP.stage.isConnected) fitMinZoom(); });
  const LABEL_SRC = ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';

  function setTiles() {
    const m = LMAP.map;
    if (LMAP.tiles) m.removeLayer(LMAP.tiles);
    if (LMAP.fallback) return;
    const src = TILE_SRC[LMAP.layer];
    LMAP.tiles = L.tileLayer(src.url, Object.assign({ noWrap: true, bounds: WORLD_BOUNDS }, src.opt));
    LMAP.tiles.on('tileload', () => { LMAP.loaded = true; });
    // หน้าเว็บบางที่ (เช่น หน้าพรีวิว) โหลดภาพจากเซิร์ฟเวอร์ภายนอกไม่ได้: สลับไปใช้แผนที่พรมแดนล้วน
    LMAP.tiles.on('tileerror', () => { if (!LMAP.loaded && ++LMAP.errors >= 3) enterFallback(); });
    LMAP.tiles.addTo(m);
  }

  function enterFallback() {
    if (LMAP.fallback) return;
    LMAP.fallback = true;
    if (LMAP.tiles) LMAP.map.removeLayer(LMAP.tiles);
    if (LMAP.labels) LMAP.map.removeLayer(LMAP.labels);
    LMAP.tiles = LMAP.labels = null;
    LMAP.el.classList.add('is-fallback');
    syncZoomClass();
    const note = document.getElementById('mapnote');
    if (note) note.hidden = false;
    syncLayerButtons();
  }

  function syncZoomClass() {
    LMAP.el.classList.toggle('show-caps', LMAP.fallback && LMAP.map.getZoom() >= 3.5);
  }

  /* ---------- เต็มจอ: ใช้ Fullscreen API ถ้าเบราว์เซอร์อนุญาต ไม่งั้นขยายเต็มหน้าต่างแทน ---------- */
  const isFull = () => !!LMAP.stage && (document.fullscreenElement === LMAP.stage || LMAP.stage.classList.contains('is-full'));
  function syncFull() {
    const full = isFull();
    document.body.classList.toggle('map-full', LMAP.stage.classList.contains('is-full'));
    const b = LMAP.stage.querySelector('[data-action="map-full"]');
    b.innerHTML = full ? icon.shrink : icon.expand;
    b.setAttribute('aria-label', full ? 'ออกจากโหมดเต็มจอ' : 'ขยายแผนที่เต็มจอ');
    b.title = (full ? 'ออกจากโหมดเต็มจอ' : 'ขยายเต็มจอ') + ' (F)';
    setTimeout(fitMinZoom, 80);
  }
  function enterFull() {
    const st = LMAP.stage;
    const pseudo = () => { st.classList.add('is-full'); syncFull(); };
    if (st.requestFullscreen) st.requestFullscreen().then(syncFull).catch(pseudo);
    else pseudo();
  }
  function exitFull() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    LMAP.stage.classList.remove('is-full');
    syncFull();
  }
  const toggleFull = () => (isFull() ? exitFull() : enterFull());
  document.addEventListener('fullscreenchange', () => { if (LMAP.stage) syncFull(); });

  function syncLayerButtons() {
    LMAP.stage.querySelectorAll('[data-action="map-layer"]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.id === LMAP.layer));
      b.disabled = LMAP.fallback;
    });
  }

  function ensureMap() {
    if (LMAP.map) return;
    LMAP.stage = document.createElement('div');
    LMAP.stage.className = 'map-stage';
    LMAP.stage.innerHTML = `<div class="lmap"></div>
      <div class="map-ctrl">
        <div class="seg seg-map" role="group" aria-label="ภาพพื้นหลังแผนที่">
          <button type="button" data-action="map-layer" data-id="sat">ดาวเทียม</button>
          <button type="button" data-action="map-layer" data-id="terrain">ภูมิประเทศ</button>
        </div>
        <button type="button" class="map-btn" data-action="map-full"></button>
      </div>`;
    LMAP.el = LMAP.stage.querySelector('.lmap');
    const m = L.map(LMAP.el, { minZoom: 1, maxZoom: 12, zoomSnap: 1, worldCopyJump: false, maxBounds: WORLD_BOUNDS, maxBoundsViscosity: 1 });
    LMAP.map = m;
    m.createPane('labels'); m.getPane('labels').style.zIndex = 450; m.getPane('labels').style.pointerEvents = 'none';
    m.createPane('caps'); m.getPane('caps').style.zIndex = 460;
    setTiles();
    LMAP.labels = L.tileLayer(LABEL_SRC, { pane: 'labels', maxZoom: 18, noWrap: true, bounds: WORLD_BOUNDS }).addTo(m);
    LMAP.geo = L.geoJSON(window.HISTORY_BORDERS, {
      style: () => ({ className: 'lc', weight: 0.8 }),
      onEachFeature: (f, layer) => {
        layer.bindTooltip(() => tipText(f.id), { sticky: true, direction: 'top', className: 'map-tt' });
        layer.on('click', () => goCountry(f.id));
        layer.on('mouseover', () => { const t = document.getElementById('maptip'); if (t) t.textContent = tipText(f.id); });
      }
    }).addTo(m);
    LMAP.caps = L.layerGroup(COUNTRIES.filter((c) => c.cap).map((c) => {
      const mk = L.circleMarker([c.cap[1], c.cap[2]], { pane: 'caps', radius: 3, weight: 1, className: 'cap-dot' });
      mk.bindTooltip(c.cap[0], { permanent: true, direction: 'right', offset: [4, 0], className: 'cap-label' });
      mk.on('click', () => goCountry(c.code));
      return mk;
    })).addTo(m);
    m.on('zoomend', syncZoomClass);
    m.fitBounds([[-50, -165], [75, 175]]);
    syncZoomClass();
    syncLayerButtons();
    syncFull();
  }

  let mapCounts = new Map();
  function tipText(code) {
    const c = C_BY.get(code);
    return c ? `${c.th} (${c.en}) · ${mapCounts.get(code) || 0} เหตุการณ์ · เมืองหลวง ${c.cap ? c.cap[0] : '-'}` : code;
  }
  function goCountry(code) {
    const b = document.createElement('button');
    b.dataset.action = 'country'; b.dataset.id = code; b.hidden = true;
    document.body.appendChild(b); b.click(); b.remove();
  }

  function updateMap() {
    const max = Math.max(1, ...mapCounts.values());
    const cur = currentCountry() ? currentCountry().code : '';
    LMAP.geo.eachLayer((ly) => {
      const p = ly.getElement(); if (!p) return;
      const n = mapCounts.get(ly.feature.id) || 0;
      p.setAttribute('data-l', n ? Math.min(4, Math.ceil((4 * n) / max)) : 0);
      p.setAttribute('data-cur', String(ly.feature.id === cur));
    });
    if (cur && LMAP.focus !== cur) {
      LMAP.focus = cur;
      let target = null;
      LMAP.geo.eachLayer((ly) => { if (ly.feature.id === cur) target = ly; });
      if (target) LMAP.map.fitBounds(target.getBounds(), { maxZoom: 6, padding: [24, 24] });
      else if (C_BY.get(cur).cap) LMAP.map.setView([C_BY.get(cur).cap[1], C_BY.get(cur).cap[2]], 6);
    }
  }

  function renderMapView(headHTML) {
    mapCounts = countryCounts();
    if (!HAS_LEAFLET) { el.list.innerHTML = headHTML + mapHTML(); return; }
    const covered = COUNTRIES.filter((c) => mapCounts.get(c.code)).length;
    el.list.innerHTML = headHTML + `<div class="map-wrap">
      <div class="map-head"><div><h1>เลือกประเทศ</h1><p>มีเหตุการณ์แล้ว ${covered} จาก ${COUNTRIES.length} ประเทศ สีเข้มคือมีเหตุการณ์มาก คลิกประเทศเพื่อเปิดหน้ารวม</p></div>
</div>
      <div class="map-slot" id="map-slot"></div>
      <div class="map-foot"><span class="map-tip" id="maptip">ชี้หรือแตะประเทศเพื่อดูชื่อ เมืองหลวง และจำนวนเหตุการณ์</span>
        <span class="legend" aria-hidden="true"><i data-l="0"></i><i data-l="1"></i><i data-l="2"></i><i data-l="3"></i><i data-l="4"></i><b>น้อย → มาก</b></span></div>
      <p class="map-note" id="mapnote" ${LMAP.fallback ? '' : 'hidden'}>หน้านี้โหลดภาพดาวเทียมจากเซิร์ฟเวอร์ภายนอกไม่ได้ จึงแสดงพรมแดนและเมืองหลวงแทน ภาพดาวเทียมและภูมิประเทศจะแสดงเมื่อเปิดเว็บจากเครื่องหรือเซิร์ฟเวอร์ของคุณ</p>
      <div class="cgrid">${countryGridHTML()}</div></div>`;
    ensureMap();
    document.getElementById('map-slot').appendChild(LMAP.stage);
    fitMinZoom();
    updateMap();
  }

  function countryGridHTML() {
    const counts = mapCounts;
    const cur = currentCountry() ? currentCountry().code : '';
    return Object.keys(D.regions).filter((r) => r !== 'glb').map((r) => {
      const cs = COUNTRIES.filter((c) => c.r === r).sort((a, b) => (counts.get(b.code) || 0) - (counts.get(a.code) || 0) || a.th.localeCompare(b.th, 'th'));
      return `<section class="cg"><h3>${D.regions[r]}<span>${cs.filter((c) => counts.get(c.code)).length}/${cs.length}</span></h3><div class="cg-list">${cs.map((c) =>
        `<button type="button" class="cg-btn" data-action="country" data-id="${c.code}" data-zero="${!counts.get(c.code)}" aria-pressed="${c.code === cur}">${esc(c.th)}<span>${counts.get(c.code) || 0}</span></button>`).join('')}</div></section>`;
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
    const covered = COUNTRIES.filter((c) => counts.get(c.code)).length;
    const regions = Object.keys(D.regions).filter((r) => r !== 'glb');
    const grid = regions.map((r) => {
      const cs = COUNTRIES.filter((c) => c.r === r).sort((a, b) => (counts.get(b.code) || 0) - (counts.get(a.code) || 0) || a.th.localeCompare(b.th, 'th'));
      return `<section class="cg"><h3>${D.regions[r]}<span>${cs.filter((c) => counts.get(c.code)).length}/${cs.length}</span></h3><div class="cg-list">${cs.map((c) =>
        `<button type="button" class="cg-btn" data-action="country" data-id="${c.code}" data-zero="${!counts.get(c.code)}" aria-pressed="${c.code === cur}">${esc(c.th)}<span>${counts.get(c.code) || 0}</span></button>`).join('')}</div></section>`;
    }).join('');
    return `<div class="map-wrap">
      <div class="map-head"><h1>เลือกประเทศ</h1><p>มีเหตุการณ์แล้ว ${covered} จาก ${COUNTRIES.length} ประเทศ สีเข้มคือมีเหตุการณ์มาก</p></div>
      <div class="map-box">${svg}</div>
      <div class="map-foot"><span class="map-tip" id="maptip">ชี้หรือแตะประเทศเพื่อดูจำนวนเหตุการณ์</span>
        <span class="legend" aria-hidden="true"><i data-l="0"></i><i data-l="1"></i><i data-l="2"></i><i data-l="3"></i><i data-l="4"></i><b>น้อย → มาก</b></span></div>
      <div class="cgrid">${grid}</div></div>`;
  }

  /* ---------- render: detail ---------- */
  function relatedOf(e) {
    const ids = new Set(e.links);
    EVENTS.forEach((x) => { if (x.links.includes(e.id)) ids.add(x.id); });
    ids.delete(e.id);
    return [...ids].map((id) => BY_ID.get(id)).filter(Boolean).sort(byYear);
  }

  function renderDetail(items) {
    const e = BY_ID.get(state.sel);
    if (!e) {
      el.detail.innerHTML = '<div class="d-empty">เลือกเหตุการณ์จากเส้นเวลาเพื่อดูรายละเอียด</div>';
      return;
    }
    const era = eraOf(e.y);
    const idx = items.findIndex((x) => x.id === e.id);
    const prev = idx > 0 ? items[idx - 1] : null;
    const next = idx >= 0 && idx < items.length - 1 ? items[idx + 1] : null;
    const saved = state.mine.includes(e.id);
    const rel = relatedOf(e);
    const p = currentPreset();
    const cc = currentCountry();
    const whereRaw = p ? p.name : cc ? 'ประวัติศาสตร์' + cc.th : state.journey === 'mine' ? 'Journey ของฉัน' : state.journey === 'shared' ? 'Journey ที่แชร์มา' : 'เส้นเวลา';
    const where = whereRaw;

    el.detail.innerHTML = `
      <div class="d-wrap">
        <button type="button" class="d-back" data-action="close-detail">${icon.left}กลับไปที่${/^[A-Za-z]/.test(where) ? ' ' : ''}${esc(where)}</button>
        <div class="d-kicker"><b>${era.name}</b><span>·</span><span>${idx >= 0 ? `${idx + 1} จาก ${items.length} ใน${/^[A-Za-z]/.test(where) ? ' ' : ''}${esc(where)}` : 'อยู่นอกตัวกรองปัจจุบัน'}</span></div>
        <div class="d-year">${esc(primaryYear(e))} <span style="color:var(--muted);font-weight:500;font-size:14px">· ${esc(secondaryYear(e))}</span></div>
        <h2 class="d-title">${esc(e.title)}</h2>
        <div class="d-tags">
          ${e.countries.slice(0, 8).map((c) => `<button type="button" class="tag tag-c" data-action="country" data-id="${c}">${icon.pin}${esc(cName(c))}</button>`).join('')}
          <button type="button" class="tag" data-action="only" data-key="regions" data-id="${e.region}">${D.regions[e.region]}</button>
          ${e.themes.map((t) => `<button type="button" class="tag" data-action="only" data-key="themes" data-id="${t}">${D.themes[t]}</button>`).join('')}
        </div>
        <p class="d-lead">${esc(e.summary)}</p>
        <section class="d-sec"><h3>เกิดอะไรขึ้น</h3><p>${esc(e.detail)}</p></section>
        <section class="d-why"><h3>ทำไมถึงสำคัญ</h3><p>${esc(e.why)}</p></section>
        ${rel.length ? `<section class="d-sec"><h3>เชื่อมโยงกับ</h3><ul class="rel">${rel.map((r) => `<li><button type="button" data-action="goto" data-id="${r.id}"><span class="rel-y">${esc(primaryYear(r))}</span><span class="rel-t">${esc(r.title)}</span>${icon.right}</button></li>`).join('')}</ul></section>` : ''}
      </div>
      <div class="d-bar">
        <button type="button" class="btn save-btn" data-action="save" aria-pressed="${saved}">${saved ? icon.check + 'อยู่ใน Journey แล้ว' : icon.plus + 'เก็บเข้า Journey'}</button>
        <button type="button" class="btn nav-btn" data-action="goto" data-id="${prev ? prev.id : ''}" ${prev ? '' : 'disabled'} aria-label="เหตุการณ์ก่อนหน้า${prev ? ': ' + esc(prev.title) : ''}" title="${prev ? esc(prev.title) : ''}">${icon.left}</button>
        <button type="button" class="btn nav-btn" data-action="goto" data-id="${next ? next.id : ''}" ${next ? '' : 'disabled'} aria-label="เหตุการณ์ถัดไป${next ? ': ' + esc(next.title) : ''}" title="${next ? esc(next.title) : ''}">${icon.right}</button>
      </div>`;
  }

  /* ---------- render all ---------- */
  function render(opts) {
    const items = visibleEvents();
    ensureSelection(items);
    renderJourneys();
    renderEras();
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
    state.sel = id;
    render({ reveal: opts && opts.reveal });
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
    if (state.journey === 'shared') p.set('mine', state.shared.join(','));
    if (state.eras.size) p.set('era', [...state.eras].join(','));
    if (state.regions.size) p.set('r', [...state.regions].join(','));
    if (state.themes.size) p.set('t', [...state.themes].join(','));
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
    const shared = list('mine', (id) => BY_ID.has(id));
    if (shared.length) {
      if (shared.join() === state.mine.join()) state.journey = 'mine';
      else { state.shared = shared; state.journey = 'shared'; }
    }
    list('era', (x) => ERA_BY_ID.has(x)).forEach((x) => state.eras.add(x));
    list('r', (x) => x in D.regions).forEach((x) => state.regions.add(x));
    list('t', (x) => x in D.themes).forEach((x) => state.themes.add(x));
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
        state.journey = 'all'; state.eras.clear(); state.regions.clear(); state.themes.clear();
        state.q = ''; el.q.value = ''; state.sel = null;
        el.list.scrollTop = 0; render(); break;
      case 'journey':
        state.journey = id; state.view = 'list'; state.sel = null; state.shareMsg = '';
        el.list.scrollTop = 0; render(); break;
      case 'country':
        if (isFull()) exitFull();
        state.journey = 'c:' + id; state.view = 'list'; state.sel = null;
        state.cq = ''; if (el.cq) el.cq.value = '';
        document.body.classList.remove('filters-open'); closeDetail();
        el.list.scrollTop = 0; render(); break;
      case 'open-map':
        state.view = 'map'; document.body.classList.remove('filters-open'); closeDetail();
        el.list.scrollTop = 0; render(); break;
      case 'map-layer':
        LMAP.layer = id; writeStore();
        if (LMAP.map) { setTiles(); syncLayerButtons(); }
        break;
      case 'map-full': toggleFull(); break;
      case 'view':
        state.view = id; el.list.scrollTop = 0; render(); break;
      case 'era': toggleSet(state.eras, id); render(); break;
      case 'facet': toggleSet(state[key], id); render(); break;
      case 'clear-facet': state[key].clear(); render(); break;
      case 'only':
        state[key].clear(); state[key].add(id);
        closeDetail(); el.list.scrollTop = 0; render({ reveal: true }); break;
      case 'clear-all':
        state.eras.clear(); state.regions.clear(); state.themes.clear(); state.q = ''; el.q.value = '';
        render({ reveal: true }); break;
      case 'select': select(id, { open: true }); break;
      case 'goto':
        if (!visibleEvents().some((e) => e.id === id)) {
          // เหตุการณ์ที่เชื่อมโยงอาจอยู่นอกเส้นทาง/ตัวกรองปัจจุบัน: กลับไปเส้นเวลาทั้งหมดเพื่อให้เห็นในบริบท
          state.journey = 'all'; state.eras.clear(); state.regions.clear(); state.themes.clear(); state.q = ''; el.q.value = '';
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

  document.querySelectorAll('.seg button[data-cal]').forEach((b) => b.addEventListener('click', () => {
    state.cal = b.dataset.cal; writeStore(); render();
  }));

  el.list.addEventListener('mouseover', (ev) => {
    const t = ev.target.closest('[data-tip]');
    const tip = document.getElementById('maptip');
    if (t && tip) tip.textContent = t.dataset.tip;
  });

  let qTimer;
  el.q.addEventListener('input', () => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { state.q = el.q.value.trim().toLowerCase(); el.list.scrollTop = 0; render(); }, 120);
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
  readHash();
  render({ reveal: true });
})();
