/* ตรวจข้อมูลเหตุการณ์ทั้งหมด: รหัสซ้ำ ลิงก์เสีย รหัสประเทศหรือหัวข้อผิด ปีไม่ตรงกับข้อความ ฟิลด์ที่ขาด และประเทศที่มีเนื้อหาน้อย
 * ใช้: npm run check   (จบด้วยรหัส 1 ถ้าพบข้อผิดพลาด)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'data');
const D = require(path.join(dir, 'events.js'));
const { COUNTRIES } = require(path.join(dir, 'world.js'));
const files = fs.readdirSync(path.join(dir, 'countries')).filter((f) => f.endsWith('.js'));
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const errors = [];
const events = D.events.map((e) => ({ e, f: 'events.js' }));
files.forEach((f) => {
  if (!html.includes('data/countries/' + f)) errors.push(f + ': ไม่มี <script> ใน index.html');
  require(path.join(dir, 'countries', f)).forEach((e) => events.push({ e, f }));
});
const full = {};
fs.readdirSync(path.join(dir, 'full')).filter((f) => f.endsWith('.js') && f !== 'index.js').forEach((f) => { const d = require(path.join(dir, 'full', f)); full[d.code] = d; });
const codes = new Set(COUNTRIES.map((c) => c.code));
const ids = new Map();
events.forEach(({ e, f }) => { if (ids.has(e.id)) errors.push(`${f} ${e.id}: รหัสซ้ำกับ ${ids.get(e.id)}`); ids.set(e.id, f); });
Object.values(full).forEach((d) => d.items.forEach((e) => ids.set(e.id, 'full')));
const count = new Map(COUNTRIES.map((c) => [c.code, full[c.code] ? full[c.code].items.length : 0]));
events.forEach(({ e, f }) => {
  const bad = (m) => errors.push(`${f} ${e.id}: ${m}`);
  if (!Number.isInteger(e.y) || e.y === 0) bad('ปีไม่ถูกต้อง');
  ['title', 'summary', 'detail', 'why'].forEach((k) => { if (!e[k]) bad('ไม่มี ' + k); });
  if (!e.themes || !e.themes.length || e.themes.some((t) => !(t in D.themes))) bad('หัวข้อไม่ถูกต้อง');
  (e.countries || []).forEach((c) => { if (codes.has(c)) count.set(c, count.get(c) + 1); else bad('ไม่รู้จักประเทศ ' + c); });
  (e.links || []).forEach((l) => { if (!ids.has(l)) bad('ลิงก์ไปหาเหตุการณ์ที่ไม่มี: ' + l); });
  if (e.label && !/ศตวรรษ/.test(e.label) && !e.label.replace(/,/g, '').includes(String(Math.abs(e.y)))) bad('ข้อความปีไม่ตรงกับ y: ' + e.label);
});
D.journeys.forEach((j) => j.ids.forEach((id) => { if (!ids.has(id)) errors.push('เรื่องเล่า ' + j.id + ': ไม่มีเหตุการณ์ ' + id); }));
// ภาพและวิดีโอ: ต้องอ้างถึงเหตุการณ์ที่มีจริง มีผู้สร้างและสัญญาที่เปิดให้ใช้ซ้ำ
global.window = {};
require(path.join(dir, 'media.js'));
const M = global.window.HISTORY_MEDIA;
const FREE = /^(public domain|pd|cc0|cc[ -]by(-sa)?([ -]|$)|no restrictions|kogl type 1|ogl|attribution|copyrighted free use)/i;
M.files.forEach((f) => { if (!f[4] || !M.lic[f[5]] || !FREE.test(M.lic[f[5]][0]) || /(^|[ -])n[cd]([ -]|$)/i.test(M.lic[f[5]][0])) errors.push('ภาพ ' + f[0] + ': เครดิตหรือสัญญาไม่ครบ'); });
Object.entries(M.img).forEach(([id, i]) => { if (!ids.has(id) || !M.files[i]) errors.push('ภาพของ ' + id + ' ไม่ถูกต้อง'); });
Object.entries(M.vid).forEach(([id, v]) => { if (!ids.has(id) || v.some((x) => !M.yt[x] || !M.yt[x][1] || !M.yt[x][3])) errors.push('วิดีโอของ ' + id + ' ไม่ถูกต้อง'); });
const low = COUNTRIES.filter((c) => count.get(c.code) < 4);
errors.forEach((x) => console.log('ผิด  ' + x));
console.log(`${Object.keys(M.img).length} รายการมีภาพ, ${Object.keys(M.vid).length} รายการมีวิดีโอ`);
console.log(`${events.length} เหตุการณ์, ${COUNTRIES.length} ประเทศ, น้อยที่สุด ${Math.min(...count.values())} รายการต่อประเทศ, ผิด ${errors.length} จุด`);
if (low.length) console.log('ต่ำกว่า 4 รายการ: ' + low.map((c) => c.th + ' ' + count.get(c.code)).join(', '));
process.exit(errors.length ? 1 : 0);
