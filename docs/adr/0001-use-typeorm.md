# ใช้ TypeORM เป็น ORM

โจทย์ให้เลือกระหว่าง Prisma กับ TypeORM ส่วนระบบนี้ต้องบังคับใช้นโยบายหมวด 4.2 และกันข้อมูลชนกันเมื่อมีการอนุมัติพร้อมกัน เราเลือก TypeORM เพราะ row lock (`pessimistic_write`), CHECK constraint (`@Check`) และ partial index (`@Index` ที่มี `where`) เขียนผ่าน API ของ ORM ได้เลย และ CI ซึ่งแก้ไม่ได้ก็ไม่ต้องมีขั้น generate client

## ตัวเลือกที่พิจารณา

- **Prisma 7**: type safety ดีกว่า และ schema อ่านง่าย แต่การ lock แถวต้องเขียน SQL ผ่าน `$queryRaw` ส่วน CHECK constraint ต้องเขียนใน migration เอง partial index เพิ่งเปิดเป็น preview feature ในรุ่น 7.4 และต้องหาทางรัน `prisma generate` ใน CI ผ่าน script ของ package

## ผลที่ตามมา

- เงื่อนไขที่เขียนเป็น string ใน QueryBuilder ไม่มี type ช่วยตรวจ query กลุ่มนี้จึงต้องมี test ครอบ
- ทุกครั้งที่แก้หรือลบ `where` ของ partial index ต้องตรวจ migration ที่ generate ออกมา เพราะมี [bug ที่ยังเปิดอยู่](https://github.com/typeorm/typeorm/issues/12988) ว่า TypeORM ตรวจไม่พบการเปลี่ยนแปลงนี้ใน index ที่ตั้งชื่อเอง
