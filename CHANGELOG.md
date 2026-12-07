# 📝 บันทึกประวัติการปรับปรุงระบบ (System Changelog & Modification Notes)

เอกสารนี้รวบรวมรายละเอียดการแก้ไขและพัฒนาระบบทั้งหมด เพื่อใช้เป็นข้อมูลอ้างอิงสำหรับการตรวจสอบ การพัฒนาต่อ และการนำไปใช้งาน

---

## 📌 สรุปโจทย์ความต้องการหลัก (Core Requirements)

1. **เปลี่ยนระบบสต็อกสินค้าจากอาหารเป็นวัตถุดิบ (Raw Materials Inventory)**:
   - เดิม: ตัดสต็อกเมนูอาหารตรงๆ
   - ใหม่: คลังเก็บเฉพาะวัตถุดิบ (เนื้อหมู, ไก่, กุ้ง, ข้าว, ไข่ ฯลฯ) พร้อมระบบสูตรอาหาร (`product_ingredients`) ที่คำนวณและตัดสต็อกวัตถุดิบอัตโนมัติเมื่อมีการสั่งอาหาร
2. **เปลี่ยนระบบชำระเงินเป็นชำระเงินหลังทานอาหารเสร็จ (Dine-in Pay-after-eating)**:
   - เดิม: ชำระเงินทันทีในขั้นตอนตะกร้าสินค้า (Pre-paid)
   - ใหม่: สั่งอาหารเข้าครัวก่อนโดยยังไม่ต้องชำระเงิน (`payment_status: 'unpaid'`) แล้วชำระเงินเมื่ออาหารเสิร์ฟและทานเสร็จเรียบร้อย
3. **ปรับวงจรสถานะออเดอร์เป็น 6 ขั้นตอน**:
   $$\text{1. รับออเดอร์} \longrightarrow \text{2. ยืนยันออเดอร์} \longrightarrow \text{3. ลงมือทำ} \longrightarrow \text{4. อาหารเสร็จรอเสิร์ฟ} \longrightarrow \text{5. เสิร์ฟสำเร็จ} \longrightarrow \text{6. จ่ายตัง}$$

---

## 🛠️ รายละเอียดการแก้ไขแยกตามไฟล์ (File-by-File Changes)

### 1. ระบบหลังบ้าน (Backend)

#### 📄 `backend/src/database/init.js`
- **เพิ่มตาราง `inventory` (วัตถุดิบ)**:
  - รองรับปริมาณและจุดเตือนเป็นทศนิยม `DECIMAL(10,2)`
  - ฟิลด์: `name`, `quantity`, `unit`, `low_stock_threshold`, `status` (`ok`, `low_stock`, `out_of_stock`)
- **เพิ่มตาราง `product_ingredients` (สูตรอาหาร)**:
  - เชื่อม `product_id` กับ `inventory_id` พร้อมฟิลด์ `quantity_used` (ปริมาณวัตถุดิบที่ใช้ต่อ 1 จาน)
- **ปรับตาราง `orders`**:
  - เพิ่มคอลัมน์ `table_no VARCHAR(50) DEFAULT '1'` รองรับการระบุโต๊ะ
  - ปรับค่าเริ่มต้นของ `payment_status` เป็น `'unpaid'`
  - มีคำสั่ง Migration อัตโนมัติ (`ALTER TABLE`) หากคอลัมน์ยังไม่มีในฐานข้อมูลเดิม
- **ปรับตาราง `stock_logs`**:
  - เปลี่ยนให้เชื่อมโยงกับ `inventory_id` แทน `product_id`
- **ระบบ Auto-seeding**:
  - ตรวจสอบว่าถ้าตาราง `users` ยังว่างเปล่า จะเรียก `seedDatabase()` มาใส่ข้อมูลเริ่มต้นให้อัตโนมัติทันที

#### 📄 `backend/src/routes/orders.js`
- **สร้างออเดอร์ (`POST /api/orders`)**:
  - รับฟิลด์ `table_no` และบันทึกลงฐานข้อมูล
  - กำหนดสถานะเริ่มต้นเป็น `status: 'pending'` และ `payment_status: 'unpaid'`
  - ทำการคำนวณและตัดสต็อกวัตถุดิบในตาราง `inventory` ตามสูตรใน `product_ingredients` พร้อมบันทึกลง `stock_logs`
- **อัปเดตสถานะออเดอร์ (`PUT /api/orders/:id/status`)**:
  - รองรับสถานะ 6 ขั้นตอน: `['pending', 'confirmed', 'preparing', 'ready', 'served', 'completed', 'cancelled']`
  - รองรับการอัปเดต `payment_status` ควบคู่กัน
  - **ระบบคืนวัตถุดิบอัตโนมัติ**: หากออเดอร์ถูกยกเลิก (`status === 'cancelled'`) ระบบจะดึงประวัติจาก `stock_logs` แล้วคืนปริมาณวัตถุดิบกลับเข้าคลัง
- **ดึงข้อมูลออเดอร์ (`GET /api/orders`, `GET /api/orders/:id`, `GET /api/orders/track/:orderCode`)**:
  - ดึงข้อมูล `table_no` และรายการสินค้าครบถ้วน

#### 📄 `backend/src/routes/inventory.js`
- เปลี่ยนจากจัดการอาหารเป็นจัดการวัตถุดิบโดยตรง
- ฟังก์ชันคำนวณสถานะอัตโนมัติ: `ok`, `low_stock` (ต่ำกว่า threshold), `out_of_stock` ($\le 0$)
- เพิ่ม Endpoint:
  - `GET /api/inventory` — รายการวัตถุดิบทั้งหมด เรียงตามความเร่งด่วนของสถานะ
  - `GET /api/inventory/alerts/low-stock` — แจ้งเตือนวัตถุดิบใกล้หมด/หมด
  - `GET /api/inventory/:id` — ดูรายละเอียดวัตถุดิบ
  - `POST /api/inventory` — เพิ่มวัตถุดิบใหม่ (Admin/Manager)
  - `PUT /api/inventory/:id` — แก้ไขชื่อ/จำนวน/หน่วย/เกณฑ์เตือน (Admin/Manager)
  - `DELETE /api/inventory/:id` — ลบวัตถุดิบ (Admin/Manager)

#### 📄 `backend/src/routes/payments.js`
- **สร้าง QR Code (`POST /api/payments/create/:order_id`)**:
  - ปรับให้สร้าง QR PromptPay ตามยอดสุทธิของออเดอร์เมื่อลูกค้าพร้อมชำระเงิน
- **ยืนยันการชำระเงิน (`PUT /api/payments/:order_id/verify`)**:
  - รองรับการระบุช่องทางชำระเงิน (`payment_method`: `'promptpay'` หรือ `'cash'`)
  - สร้างรายการ Payment บนตารางอัตโนมัติกรณีชำระด้วยเงินสด
  - เมื่อ `payment_status === 'completed'`: อัปเดตออเดอร์เป็น `status: 'completed'` และ `payment_status: 'paid'` พร้อมลงประวัติใน `payment_history`

#### 📄 `backend/seed.js`
- แปลงเป็นโมดูลที่ export ฟังก์ชัน `seedDatabase(dbPool)`
- เพิ่มข้อมูลผู้ใช้ทดสอบ 5 บทบาท: `admin`, `manager`, `chef`, `staff`, `customer` (รหัสผ่าน: `password123`)
- เพิ่มหมวดหมู่อาหารและเมนูอาหารตัวอย่าง
- **เพิ่มวัตถุดิบเริ่มต้น 14 รายการ**: ข้าวหอมมะลิ, เนื้อหมูสับ, กุ้งขาวสด, เนื้อไก่สด, ไข่ไก่สด, ใบกะเพรา, พริกขี้หนูสด, เส้นผัดไทย, กะทิสด, ผงชาไทย, นมข้นหวาน, มะนาวสด, ข้าวเหนียวมูน, มะม่วงน้ำดอกไม้
- **เพิ่มสูตรอาหารเชื่อมโยงวัตถุดิบ (`product_ingredients`)**: กำหนดสัดส่วนวัตถุดิบที่ใช้ในแต่ละจาน เช่น ข้าวกะเพราหมูสับไข่ดาว ใช้หมูสับ 0.15 กก., ข้าว 0.20 กก., ไข่ไก่ 1 ฟอง, ใบกะเพรา 0.02 กก.

#### 📄 `backend/test_system.js`
- ปรับปรุงชุดทดสอบให้ครอบคลุมการทำงานใหม่ครบ 100%:
  - สต็อกวัตถุดิบ CRUD และแจ้งเตือนของใกล้หมด
  - การสั่งอาหารพร้อมระบุหมายเลขโต๊ะ และเริ่มต้นด้วย `unpaid`
  - วงจรออเดอร์ 6 ขั้นตอน: `pending` ➔ `confirmed` ➔ `preparing` ➔ `ready` ➔ `served` ➔ `completed`
  - การสร้าง QR Code และยืนยันการชำระเงินหลังทานเสร็จ

---

### 2. ระบบหน้าบ้าน (Frontend)

#### 📄 `frontend/src/views/Inventory.vue`
- ออกแบบหน้าใหม่เป็น "จัดการคลังวัตถุดิบ (Raw Materials Inventory)"
- สถิติ Dashboard การ์ด 4 ช่อง (ทั้งหมด, ปกติ, ใกล้หมด, หมดสต็อก)
- ตารางแสดงรายการวัตถุดิบ พร้อมปุ่มลัด `+` / `-` ปรับเพิ่มลดปริมาณได้ทันที
- โมดอลสำหรับ เพิ่ม / แก้ไข / ลบ วัตถุดิบ
- ระบบค้นหาตามชื่อ และแท็บกรองตามสถานะ

#### 📄 `frontend/src/views/Cart.vue`
- เอาหน้าต่างป๊อปอัปจ่ายเงินที่ตอนกดสั่งซื้อออก
- เพิ่มส่วนเลือกหมายเลขโต๊ะ (โต๊ะ 1 ถึง 10 หรือ สั่งกลับบ้าน)
- กล่องข้อความแจ้งเตือน "ชำระเงินหลังทานเสร็จ: ครัวจะปรุงและเสิร์ฟอาหารให้ก่อน เมื่อทานเสร็จแล้วจึงชำระเงิน"
- เมื่อกดยืนยันสั่งอาหาร จะแสดงโมดอลสำเร็จพร้อมเลขที่คำสั่งซื้อ และปุ่มนำทางไปยังหน้าติดตามคำสั่งซื้อ

#### 📄 `frontend/src/views/Kitchen.vue` (Kitchen Display System)
- แท็บแบ่งตาม 6 สถานะ:
  1. ภาพรวมทั้งหมด
  2. รับออเดอร์ใหม่ (`pending`) — มีปุ่ม "ยืนยันออเดอร์" และ "ยกเลิก"
  3. ยืนยันแล้ว (`confirmed`) — มีปุ่ม "เริ่มลงมือทำอาหาร"
  4. กำลังลงมือทำ (`preparing`) — มีปุ่ม "ปรุงเสร็จแล้ว (รอเสิร์ฟ)"
  5. รอเสิร์ฟ (`ready`) — มีปุ่ม "เสิร์ฟขึ้นโต๊ะสำเร็จ"
  6. เสิร์ฟแล้ว/รอเช็คบิล (`served`) — มีปุ่ม "💵 เช็คบิล / ชำระเงิน"
  7. จ่ายตังแล้ว (`completed`) — แสดงป้ายชำระเงินเสร็จสิ้น
- หน้าต่างโมดอลสำหรับพนักงานรับชำระเงิน:
  - แสดง QR Code PromptPay สำหรับให้ลูกค้าสแกนจ่าย
  - ปุ่มยืนยันลูกค้าสแกนจ่ายแล้ว (PromptPay)
  - ปุ่มยืนยันรับเงินสดเรียบร้อยแล้ว (Cash)
- ระบบอัปเดตข้อมูลอัตโนมัติ (Polling ทุกๆ 15 วินาที)

#### 📄 `frontend/src/views/Orders.vue`
- ออกแบบการ์ดออเดอร์ใหม่:
  - แสดงหมายเลขโต๊ะชัดเจน (`📍 โต๊ะ 3`)
  - **Progress Stepper 6 ขั้นตอน**: แสดงสถานะเรียลไทม์ว่าอาหารอยู่ในขั้นตอนใด
  - เมื่ออาหารเสิร์ฟแล้ว (`served`) กล่องชำระเงินจะกะพริบพร้อมปุ่ม "💳 สแกนชำระเงินตอนนี้"
  - โมดอลแสดง QR Code PromptPay พร้อมยอดเงินสุทธิให้ลูกค้ากดชำระเงินได้ด้วยตนเอง
  - แถบสีเขียวแจ้งเตือนเมื่อชำระเงินสำเร็จ
- ระบบอัปเดตข้อมูลอัตโนมัติ (Polling ทุกๆ 15 วินาที)

#### 📄 `frontend/src/views/Products.vue`
- นำการปิดกั้นการสั่งตามสต็อกอาหารออก (เนื่องจากเปลี่ยนไปตัดสต็อกที่วัตถุดิบแทน)
- เพิ่มป้ายกำกับ "✓ ปรุงสดใหม่"

#### 📄 `frontend/src/App.vue`
- ปรับเปลี่ยนข้อความเมนูนำทางจาก "จัดการคลังสินค้า" เป็น "🥩 จัดการคลังวัตถุดิบ"

#### 📄 ระบบรายรับประจำวัน & เชื่อมต่อ Supabase (`reports.js`, `Reports.vue`, `Dashboard.vue`)
- **`backend/src/routes/reports.js`**:
  - ปรับการคำนวณวันที่ทั้งหมดให้แปลงเป็นเวลาประเทศไทย (`Asia/Bangkok`) อย่างแม่นยำแม้ฐานข้อมูลบน Supabase จะใช้ `UTC`
  - เพิ่มการแยกยอดชำระเงินระหว่าง **PromptPay** และ **เงินสด** ใน `/api/reports/sales` และ `/api/reports/analytics/summary` พร้อมยอดออเดอร์ที่รอเช็คบิลวันนี้ (`today_unpaid_orders`, `today_unpaid_amount`)
  - เพิ่ม `GET /api/reports/daily/:date` สำหรับดูรายละเอียดบิลที่ชำระแล้วทั้งหมดในวันที่ระบุ
- **`frontend/src/views/Reports.vue`**:
  - เพิ่มการ์ดสรุปรายรับวันนี้ (รวม, PromptPay, เงินสด, รอเช็คบิล)
  - เพิ่มตาราง **รายรับประจำวัน (Daily Revenue)** พร้อมปุ่มเลือกช่วงเวลา (`วันนี้`, `7 วันล่าสุด`, `เดือนนี้`, `ทั้งหมด`) และเลือกช่วงวันที่เองได้
  - เพิ่มหน้าต่างโมดอล **"ดูบิลของวัน"** แสดงรายการออเดอร์และช่องทางชำระของแต่ละวัน
- **`frontend/src/views/Dashboard.vue`**:
  - แสดงสรุปรายรับวันนี้แยกตามช่องทางชำระเงิน (PromptPay vs เงินสด), ยอดรอเช็คบิลวันนี้ และปุ่มลิงก์ไปยังหน้ารายงานรายวัน

#### 📄 อัปเกรดความปลอดภัยและฟีเจอร์ระบบชำระเงิน (`payments.js`, `orders.js`, `PromptPayQr.vue`, `Orders.vue`, `Kitchen.vue`)
- **แยกสิทธิ์การยืนยันชำระเงิน & แจ้งโอนของลูกค้า**:
  - เพิ่ม `POST /api/payments/:order_id/notify` ให้ลูกค้ากดแจ้งโอน PromptPay หรือขอชำระเงินสด (`awaiting_verification`) โดยยังไม่ปิดบิลเอง
  - ล็อกสิทธิ์ `PUT /api/payments/:order_id/verify` และ `PUT /api/orders/:id/status` ให้เฉพาะพนักงาน/ผู้ดูแล (`admin`, `manager`, `staff`) พร้อมระบบ Idempotency ป้องกันบันทึกซ้ำใน `payment_history`
- **Dynamic PromptPay QR Code (`PromptPayQr.vue`)**:
  - สร้าง QR Code ล็อกยอดเงินสุทธิอัตโนมัติจาก `payment.qr_code` (รองรับตัวแปร `PROMPTPAY_ID` ใน Backend)
- **เปิดชำระเงินหลังเสิร์ฟสำเร็จ & รวมบิลตามโต๊ะ**:
  - หน้า [Orders.vue](frontend/src/views/Orders.vue) เปิดปุ่มชำระเงินเฉพาะเมื่อสถานะถึง `served`
  - หน้า [Kitchen.vue](frontend/src/views/Kitchen.vue) แสดงแจ้งเตือนเมื่อลูกค้าแจ้งโอน และมีฟีเจอร์ **"เช็คบิลรวมทั้งโต๊ะ"** (`/api/payments/batch/create` และ `/api/payments/batch/verify`)

---

## 📊 ผังความสัมพันธ์ฐานข้อมูล (Database Schema)

```
[categories] ──< [products] ──< [product_ingredients] >── [inventory (วัตถุดิบ)]
                      │                                            │
                      v                                            v
                [order_items] ──< [orders] ───────────────> [stock_logs]
                                     │
                                     v
                                [payments] ──> [payment_history]
```

---

## 🚀 สรุปคำสั่งการรันและทดสอบระบบ

### 1. ทดสอบ Backend
```bash
cd backend
npm test
```

### 2. บิลด์ตรวจสอบ Frontend
```bash
cd frontend
npm run build
```

### 3. รันทั้งระบบผ่าน Docker
```bash
docker-compose up -d
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:5000`
- Health check: `http://localhost:5000/health`
