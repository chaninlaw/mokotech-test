# Equipment Inspection Deferral

ระบบขอเลื่อนกำหนดตรวจสอบอุปกรณ์ แบ่งเป็น API (`backend/`, NestJS 12 + TypeORM + PostgreSQL) กับเว็บ (`frontend/`, React 19 + Vite 8) คำศัพท์ในโค้ดตาม `GLOSSARY.md` ส่วนการตัดสินใจหลักอยู่ใน `docs/adr/` และสรุปการตีความ requirement กับสิ่งที่ตัดออกอยู่ใน `DECISIONS.docx` (ฉบับ Markdown ที่เนื้อหาเหมือนกันอยู่ใน `DECISIONS.md`)

## รันบนเครื่อง

ต้องใช้ Node 20.19 ขึ้นไป และ Docker

พอร์ต 5432, 3000 และ 5173 มักมีโปรเจกต์อื่นจองไว้ ตอน dev จึงใช้พอร์ตที่ชนยากแทน ได้แก่ Postgres `55432`, API `33000` และเว็บ `35173`

```sh
# PostgreSQL 16 พร้อม seed.sql ที่พอร์ต 55432
docker compose -f docker-compose.yml -f scripts/dev-db.compose.yml up -d --wait

cd backend
npm ci
export DATABASE_URL=postgresql://appuser:devpassword@localhost:55432/inspection
npm run migration:run
npm run start:dev             # API ที่ http://localhost:33000 (ค้าง terminal นี้ไว้)

# เปิด terminal ที่สอง แล้วเริ่มจาก root ของ repo
cd frontend
npm ci
npm run dev                   # เว็บที่ http://localhost:35173
```

`docker-compose.yml` ยังเป็นตามโจทย์ (พอร์ต 5432) `scripts/dev-db.compose.yml` ซ้อนทับเพื่อเปลี่ยนแค่พอร์ตของ DB และไม่ถูกโหลดเองถ้าไม่ระบุ `-f` ถ้าจะรันตามโจทย์เป๊ะ ๆ ก็ใช้ `docker compose up -d` แล้วตั้ง `DATABASE_URL` ไปที่ 5432 แทน ถ้าสลับไปมาระหว่างสองแบบ Compose จะสร้าง container `inspection-db` ใหม่ แต่ข้อมูลยังอยู่ใน volume เดิม

หรือรันทั้งสองฝั่งใน terminal เดียวด้วย `scripts/dev-runner.sh` script จะรัน migration ก่อน แล้วรวม output ของ backend กับ frontend ไว้ด้วยกัน ทุกบรรทัดมีเวลาและป้ายสีบอกว่ามาจากฝั่งไหน บรรทัดที่ดูเป็น error จะมีแถบสีแดงนำหน้า กด Ctrl-C ทีเดียวก็หยุดทั้งคู่ ถ้าฝั่งใดฝั่งหนึ่งล้ม อีกฝั่งก็หยุดตาม

```sh
scripts/dev-runner.sh --with-db   # เปิด Postgres ด้วย docker compose ให้ด้วย
scripts/dev-runner.sh --help      # ตัวเลือกอื่น
```

dev-runner ใช้พอร์ตชุดเดียวกัน เปลี่ยนได้ด้วย `DEV_DB_PORT`, `PORT` และ `WEB_PORT`

เว็บเรียก API ผ่าน `/api` แล้ว Vite proxy ต่อไปที่ `http://localhost:33000` ถ้า API อยู่พอร์ตอื่นก็ตั้ง `API_URL` ตอนรัน `npm run dev` ส่วนพอร์ตของเว็บเปลี่ยนด้วย `WEB_PORT` Vite ตั้ง `strictPort` ไว้ ถ้าพอร์ตไม่ว่างจะล้มทันที ไม่ย้ายไปพอร์ตอื่นเอง

ระบบไม่มี login ทุก request ระบุตัวผู้ใช้ด้วย header `X-User-Id` เลือกผู้ใช้ได้จาก dropdown มุมขวาบนของเว็บ `GET /users` เปิดให้เรียกได้โดยไม่ต้องมี header เพราะ dropdown ต้องโหลดรายชื่อมาให้เลือกก่อน ส่วน endpoint อื่นตอบ 401 เมื่อไม่มี header หรือ id ไม่ตรงกับผู้ใช้ในระบบ

## Test

```sh
cd backend
DATABASE_URL=postgresql://appuser:devpassword@localhost:55433/inspection npm test
```

test บูตแอปจริงต่อกับ `DATABASE_URL` รัน migration ครั้งเดียวก่อนเริ่ม แล้วแต่ละ test ใส่ข้อมูลของตัวเองและ `TRUNCATE` ทิ้งเมื่อจบ จึงห้ามชี้ไปที่ DB ที่มีข้อมูลจริงหรือ DB ที่ใช้ dev อยู่ ให้เปิด PostgreSQL อีกตัวที่ว่าง เช่น

```sh
docker run -d --name inspection-test -p 55433:5432 \
  -e POSTGRES_USER=appuser -e POSTGRES_PASSWORD=devpassword -e POSTGRES_DB=inspection postgres:16
```

"วันนี้" ของระบบคือวันตามปฏิทิน `Asia/Bangkok` ซึ่งมาจาก `Clock` provider ทุกจุดที่เทียบวันที่กับวันนี้ต้อง inject ตัวนี้ test ก็ override เป็น `FixedClock` เพื่อกำหนดวันเอง

## Migration

baseline migration สร้าง `app_user` กับ `equipment` ด้วย `IF NOT EXISTS` และ DDL ชุดเดียวกับ `seed.sql` migration ชุดเดียวจึงรันได้ทั้งบน DB ใน docker ที่มี seed แล้ว และบน DB ว่างใน CI

```sh
npm run migration:show
npm run migration:generate -- src/database/migrations/<Name>
npm run typeorm -- schema:log   # ควรขึ้นว่า schema up to date
```

migration ที่ generate แล้วต้องเพิ่มเข้า array `migrations` ใน `src/database/data-source-options.ts` เอง เพราะเราไม่ใช้ glob ให้รายการเดียวกันใช้ได้ทั้งตอนรันจาก `src` ใน test และจาก `dist`

CLI ของ TypeORM รันผ่าน `tsx` (`node --import tsx`) แทน `typeorm-ts-node-esm` ลองแล้วทั้งสองแบบใช้ได้กับ NestJS 12 ที่เป็น ESM แต่แบบหลังต้องติดตั้ง `ts-node` ซึ่งหยุดพัฒนาไปแล้ว ข้อแลกเปลี่ยนคือ `tsx` ไม่ emit decorator metadata ทุก column ใน entity จึงต้องระบุ `type` ให้ชัด

## Frontend stack

- TanStack Router แบบ file-based (`src/routes/`) ไฟล์ `src/routeTree.gen.ts` generate อัตโนมัติตอน `dev`/`build` และต้อง commit ไว้ เพราะ CI รัน lint กับ `tsc` ก่อน `vite build`
- TanStack Query ถือ server state ทั้งหมด พอเปลี่ยนผู้ใช้ก็ล้าง cache ทุก query เพราะข้อมูลบางอย่างขึ้นกับว่าใครเป็นคนดู ยกเว้นรายชื่อผู้ใช้ที่เหมือนกันทุกคน ถ้าล้างรายชื่อไปด้วย Select จะไม่มีตัวเลือกเหลือแล้ว reset ค่าผู้ใช้ทิ้ง
- Zustand เก็บ `currentUserId` ซึ่ง persist ลง localStorage กับข้อความยืนยันหลัง action (`notice-store.ts`) ซึ่งไม่ persist และแสดงเฉพาะบนหน้าที่เกิด action
- TanStack Table v8 (pin ไว้ที่ 8.21.3) ถือ state ของตาราง ส่วน search, sort และแบ่งหน้าทำที่ API (`manualSorting`, `manualPagination`) โครงตารางมาจาก pattern data-table ของ shadcn/ui ยังไม่ขึ้น v9 เพราะ API เปลี่ยนจากที่ recipe ของ shadcn เขียนไว้
- TanStack Devtools (`@tanstack/react-devtools` pin ไว้ที่ 0.10.15 เพราะยังเป็น 0.x) เป็น shell เดียวที่รวม panel ของ Query และ Router โหลดเฉพาะตอน dev
