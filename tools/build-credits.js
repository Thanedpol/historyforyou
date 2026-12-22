/* สร้าง credits.html จาก data/media.js: รายชื่อภาพทั้งหมดพร้อมผู้สร้าง สัญญาอนุญาต และหน้าต้นทาง และวิดีโอพร้อมช่องเจ้าของ
 * ใช้: npm run build:credits
 */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
global.window = {};
require(path.join(root, 'data', 'media.js'));
const M = global.window.HISTORY_MEDIA;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const link = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`;
const rows = M.files.slice().sort((a, b) => a[0].localeCompare(b[0])).map(([name, , , , by, l]) => {
  const [lic, url] = M.lic[l];
  return `<tr><td>${link('https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(name.replace(/ /g, '_')), name.replace(/\.\w+$/, ''))}</td><td>${esc(by)}</td><td>${url ? link(url, lic) : esc(lic)}</td></tr>`;
}).join('\n');
const vids = Object.entries(M.yt).map(([id, [t, ch, , url]]) => `<tr><td>${link('https://www.youtube.com/watch?v=' + id, t)}</td><td>${link(url, ch)}</td></tr>`).join('\n');
const maps = [
  ['พรมแดนตามยุค ย่อขนาดและปรับชื่อจากต้นฉบับ', link('https://github.com/aourednik/historical-basemaps', 'historical-basemaps') + ' โดย André Ourednik', link('data/history/LICENSE', 'GPL-3.0')],
  ['ภาพดาวเทียม Blue Marble', link('https://www.earthdata.nasa.gov/gibs', 'NASA GIBS / ESDIS'), 'เปิดให้ใช้ได้ทุกงาน'],
  ['ภาพภูมิประเทศ ASTER GDEM', 'METI และ NASA ผ่าน ' + link('https://www.earthdata.nasa.gov/gibs', 'NASA GIBS / ESDIS'), 'เปิดให้ใช้ได้ทุกงาน'],
  ['ชื่อประเทศและเมือง', 'OpenStreetMap contributors', link('https://www.openstreetmap.org/copyright', 'ODbL')],
  ['พรมแดนปัจจุบันและเขตจังหวัด', link('https://www.naturalearthdata.com/', 'Natural Earth'), 'Public domain'],
  ['ความสูงภูมิประเทศ 3D', link('https://github.com/tilezen/joerd/blob/master/docs/attribution.md', 'Mapzen Terrain Tiles'), 'ตามแหล่งข้อมูลแต่ละแห่ง'],
  ['รายชื่อผู้ปกครองและเส้นเวลา', 'Wikipedia และ Wikidata เรียบเรียงใหม่เป็นภาษาไทย', link('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0')],
].map((r) => '<tr>' + r.map((c) => `<td>${c}</td>`).join('') + '</tr>').join('\n');
fs.writeFileSync(path.join(root, 'credits.html'), `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>เครดิตภาพ วิดีโอ และแผนที่ | ลำดับกาล</title>
  <link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
  <link href="https://fonts.googleapis.com/css2?family=Anuphan:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="assets/styles.css">
</head>
<body class="credits">
  <header><a href="index.html">กลับไปที่ลำดับกาล</a><h1>เครดิตภาพ วิดีโอ และแผนที่</h1>
    <p>ภาพประกอบทั้งหมดมาจาก Wikimedia Commons เลือกเฉพาะภาพสาธารณสมบัติหรือภาพที่สัญญาอนุญาตเปิดให้ใช้ซ้ำ บนเว็บแสดงแบบย่อขนาดและอาจตัดขอบตามกรอบ ภาพที่ใช้สัญญา CC BY-SA ยังอยู่ภายใต้สัญญาเดิม</p>
    <p>วิดีโอเล่นจาก YouTube ของช่องเจ้าของคลิปโดยตรง ลิขสิทธิ์เป็นของแต่ละช่อง เว็บนี้ไม่ได้คัดลอกหรือเก็บไฟล์วิดีโอไว้</p>
    <p>หากคุณเป็นเจ้าของผลงานและต้องการแก้เครดิตหรือให้นำออก แจ้งได้ที่ ${link('https://github.com/Thanedpol/historyforyou/issues', 'หน้า Issues ของโครงการ')}</p></header>
  <h2>ภาพ ${M.files.length} ภาพ</h2>
  <div class="cr-wrap"><table><thead><tr><th>ภาพ</th><th>ผู้สร้าง</th><th>สัญญาอนุญาต</th></tr></thead><tbody>
${rows}
  </tbody></table></div>
  <h2>วิดีโอ ${Object.keys(M.yt).length} คลิป</h2>
  <div class="cr-wrap"><table><thead><tr><th>วิดีโอ</th><th>ช่อง</th></tr></thead><tbody>
${vids}
  </tbody></table></div>
  <h2>แผนที่และข้อมูล</h2>
  <div class="cr-wrap"><table><thead><tr><th>ข้อมูล</th><th>ที่มา</th><th>สัญญาอนุญาต</th></tr></thead><tbody>
${maps}
  </tbody></table></div>
</body>
</html>
`);
console.log('credits.html: ' + M.files.length + ' ภาพ, ' + Object.keys(M.yt).length + ' วิดีโอ');
