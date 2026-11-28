// Builds DECISIONS.docx (for the reviewer) and DECISIONS.md (for agents) at the
// repo root from the content below, so the two never drift apart.
//
//   cd scripts/decisions && npm ci && npm run build
//
// The template asks for one page: after editing, convert the .docx to PDF and
// check it is still one page.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, LevelFormat, AlignmentType,
} = require('docx');

const FONT = { ascii: 'Tahoma', hAnsi: 'Tahoma', cs: 'Tahoma', eastAsia: 'Tahoma' };
const SIZE = 22; // half-points, so 11 pt
const ROOT = path.resolve(__dirname, '../..');

// Inline markup: `code` becomes dark red, **bold** becomes bold.
function runs(text) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/).filter(Boolean);
  return parts.map((p) => {
    if (p.startsWith('`')) {
      return new TextRun({ text: p.slice(1, -1), color: '7B2C2C' });
    }
    if (p.startsWith('**')) return new TextRun({ text: p.slice(2, -2), bold: true, boldComplexScript: true });
    return new TextRun({ text: p });
  });
}

// Each helper also records the Markdown version, so DECISIONS.md and .docx share one source.
const md = [];
let prevList = null;
const block = (kind) => { if (prevList !== kind) md.push(''); prevList = kind; };
const h = (t) => { block('h'); md.push(`## ${t}`); prevList = null; return new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] }); };
const p = (t) => { block('p'); md.push(t); prevList = null; return new Paragraph({ children: runs(t) }); };
const li = (t, ref = 'bullet') => { block(ref); md.push(`${ref === 'bullet' ? '-' : '1.'} ${t}`); return new Paragraph({ numbering: { reference: ref, level: 0 }, children: runs(t) }); };
const ol = (t) => li(t, 'number');
const TITLE = 'DECISIONS — ระบบขอเลื่อนกำหนดตรวจสอบอุปกรณ์';
md.push(`# ${TITLE}`);

const body = [
  new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(TITLE)] }),

  h('1. จุดที่ requirement กำกวม และสมมติฐานที่เลือกใช้'),
  li('**"เลื่อนซ้ำได้ไม่เกิน 1 ครั้งต่อรอบ"** ตีความได้ว่า (ก) เลื่อนได้รวมสองครั้ง หรือ (ข) หัวหน้างานอนุมัติได้แค่การเลื่อนครั้งแรก เลือก (ข) เพราะถ้าผิดก็แค่ส่งเรื่องให้ผู้จัดการฝ่ายบ่อยเกิน ไม่ได้ปล่อยให้เลื่อนเกิน'),
  li('**"ไม่เกิน 30 วัน นับจากกำหนดเดิม"** ตีความได้ว่า (ก) นับจากกำหนดปัจจุบันทีละคำขอ หรือ (ข) นับสะสมจากกำหนดก่อนการเลื่อนครั้งแรกของรอบ เลือก (ข) ตามคำว่า "กำหนดเดิม" ครบ 30 วันพอดียังไม่เกิน สองแบบให้ผลต่างกันตั้งแต่การเลื่อนครั้งที่สอง ซึ่งเกินเงื่อนไขด้วยจำนวนครั้งอยู่แล้ว'),
  li('**Criticality ใช้ค่าตอนไหน** (ก) ตอนยื่น หรือ (ข) ตอนตัดสิน เลือก (ข) อุปกรณ์ที่ปรับเป็น A กลางรอบจึงเข้า §4.2 ทันที'),
  li('**คำขอที่ค้างจนวันที่ขอผ่านไปแล้ว** (ก) ยังอนุมัติได้ หรือ (ข) อนุมัติไม่ได้ เลือก (ข) เพราะจะย้ายกำหนดไปเป็นวันในอดีต คำขอหมดอายุจึงปิดได้อย่างเดียว ไม่นับเป็นการปฏิเสธ และระบบปิดให้เองตอนมีคำขอใหม่ของอุปกรณ์ตัวนั้น'),
  li('**"อ่าน role จาก app_user ก็พอ"** อ่านเป็นขั้นต่ำ role เป็นชุดสิทธิ์ตั้งต้นที่เพิ่มรายคนได้ (ADR 0002) ผู้จัดการฝ่ายตัดสินเฉพาะคำขอเกินเงื่อนไข ตามคำว่า "แทนหัวหน้างาน"'),

  h('2. ถ้าคุยกับผู้ใช้จริงได้ จะถามอะไร'),
  ol('"เลื่อนซ้ำได้ไม่เกิน 1 ครั้ง" หมายถึงเลื่อนได้รวมสองครั้ง หรือหัวหน้างานอนุมัติได้แค่ครั้งแรก'),
  ol('ถ้าผู้จัดการฝ่ายคนเดียวที่มีสิทธิ์อนุมัติคำขอเกินเงื่อนไขเป็นคนยื่นเอง ใครควรอนุมัติ และควรห้ามอนุมัติคำขอของตัวเองไหม'),
  ol('รอบการตรวจสอบจบเมื่อไหร่ และกำหนดของรอบถัดไปมาจากไหน'),
  ol('คำขอหมดอายุควรปิดเองตามเวลาและแจ้งผู้ยื่นไหม'),

  h('3. การออกแบบฐานข้อมูล'),
  li('`inspection_cycle` เก็บ `original_due_date` เป็นจุดเริ่มนับ 30 วัน สร้างตอนคำขอแรกของรอบ partial unique index `equipment_id WHERE closed_at IS NULL` กันอุปกรณ์มีสองรอบเปิดพร้อมกัน'),
  li('`deferral_request` เก็บทุกคำขอรวมที่ถูกปฏิเสธและหมดอายุ ตรวจย้อนหลังได้ว่าใครยื่น ใครตัดสิน เมื่อไหร่ เพราะอะไร `decided_by` เป็น null บนแถวที่ไม่ใช่ pending แปลว่าระบบปิดเอง CHECK บน `status` กันสถานะแปลกปลอม และ CHECK `(status = \'pending\') = (decided_at IS NULL)` กันคำขอที่ตัดสินแล้วแต่ไม่มีเวลา partial unique index `equipment_id WHERE status = \'pending\'` กันสองคำขอรอพร้อมกัน'),
  li('`role_attribute` และ `user_attribute` ใช้ PK สองคอลัมน์กันสิทธิ์ซ้ำ FK กันการอ้างแถวที่ไม่มีอยู่'),
  li('action ที่เปลี่ยนสถานะ lock แถว `equipment` (`pessimistic_write`) ก่อนอ่านประวัติ สองคนอนุมัติพร้อมกันจึงสำเร็จแค่คนเดียว constraint ข้างบนเป็นด่านสุดท้าย'),

  h('4. สิ่งที่ตัดออก/ยังไม่ทำในตอนนี้'),
  p('ตัดเพราะโจทย์ไม่ได้ขอ และเราเลือกส่งเฉพาะส่วนที่มั่นใจว่าถูก ถ้ามีเวลาเพิ่มจะทำตามลำดับนี้'),
  li('ความเห็นใต้คำขอ ตอนนี้มีแค่ `reason` กับ `decision_note`', 'number2'),
  li('ให้ผู้ยื่นยกเลิกหรือแก้คำขอที่รออยู่', 'number2'),
  li('การปิดรอบการตรวจสอบ (มี `closed_at` รองรับแล้ว)', 'number2'),
  li('การถอนสิทธิ์รายคน (deny attribute) ด้วย column `effect` ใน `user_attribute`', 'number2'),
  li('scheduler ปิดคำขอหมดอายุ, หน้าแก้ criticality และสิทธิ์, login', 'number2'),

  h('5. วิธีทำงานและเครื่องมือที่ใช้'),
  li('**TypeORM** เพราะ row lock, `@Check` และ partial index ทำผ่าน ORM ได้ และ CI ไม่ต้อง generate client (ADR 0001)'),
  li('**Frontend** React 19 + Vite 8 ตามโจทย์ TanStack Query ถือ server state และล้าง cache ตอนสลับผู้ใช้ เพราะปุ่มตัดสินขึ้นกับคนดู Zustand เก็บผู้ใช้ปัจจุบันกับข้อความยืนยันหลัง action paging ทำที่ server แทน client ตาม recipe ของ shadcn แม้โจทย์ไม่ได้ขอ เพื่อให้ถูกตั้งแต่แรก และเป็นแบบของ `common/`'),
  li('**AI** เราไม่ได้พิมพ์โค้ดเองสักบรรทัด Claude Code เขียนทั้งหมดผ่าน Agentic Engineering Workflow ให้ agent ไล่ถาม requirement เป็น ADR และ spec ใน GitHub issue แล้ว implement แบบ TDD ทีละ issue'),
];

const doc = new Document({
  styles: {
    default: { document: { run: { font: FONT, size: SIZE, sizeComplexScript: SIZE }, paragraph: { spacing: { after: 40, line: 252 } } } },
    paragraphStyles: [
      { id: 'Title', name: 'Title', basedOn: 'Normal', run: { font: FONT, size: SIZE + 8, sizeComplexScript: SIZE + 8, bold: true, boldComplexScript: true }, paragraph: { spacing: { before: 0, after: 80 }, keepNext: true } },
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', run: { font: FONT, size: SIZE + 2, sizeComplexScript: SIZE + 2, bold: true, boldComplexScript: true, color: '1F3864' }, paragraph: { spacing: { before: 120, after: 40 }, keepNext: true, outlineLevel: 0 } },
    ],
  },
  numbering: {
    config: [
      { reference: 'bullet', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 300, hanging: 200 } } } }] },
      { reference: 'number', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 300, hanging: 260 } } } }] },
      { reference: 'number2', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 300, hanging: 260 } } } }] },
    ],
  },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } } },
    children: body,
  }],
});

Packer.toBuffer(doc).then((b) => {
  const docx = path.join(ROOT, 'DECISIONS.docx');
  fs.writeFileSync(docx, b);
  // Drop ZIP folder entries: Word has refused files that have them when opened via cloud co-editing.
  try { execFileSync('zip', ['-dq', docx, '*/'], { stdio: 'ignore' }); } catch { /* none to drop */ }
  fs.writeFileSync(path.join(ROOT, 'DECISIONS.md'), md.join('\n').trimStart() + '\n');
});
