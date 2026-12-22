/* สร้าง data/full/index.js: จำนวนรายการและปีของรายการทั้งหมดในแต่ละประเทศที่มีเนื้อหาละเอียด
 * หน้าแรกใช้ปีเหล่านี้วาดแถบเวลาโดยไม่ต้องโหลดไฟล์เนื้อหา รันใหม่ทุกครั้งที่แก้ไฟล์ใน data/full/
 * ใช้: npm run build:index
 */
'use strict';
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'data', 'full');
const rows = fs.readdirSync(dir).filter((f) => f.endsWith('.js') && f !== 'index.js').sort().map((f) => {
  const d = require(path.join(dir, f));
  return `  ${d.code}: { file: '${f.slice(0, -3)}', n: ${d.items.length}, y: [${d.items.map((e) => e.y).sort((a, b) => a - b).join(',')}], t: ${JSON.stringify([...new Set(d.items.flatMap((e) => e.themes || ['soc']))])} }`;
});
fs.writeFileSync(path.join(dir, 'index.js'),
  '/* รายการไฟล์เนื้อหาละเอียดรายประเทศ สร้างโดย tools/build-index.js อย่าแก้ด้วยมือ (n = จำนวนรายการ, y = ปีของแต่ละรายการ, t = หัวข้อที่มี) */\n' +
  'window.HISTORY_FULL_INDEX = {\n' + rows.join(',\n') + '\n};\n');
console.log(rows.length + ' ประเทศ');
