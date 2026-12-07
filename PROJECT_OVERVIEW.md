# 📚 สรุปโครงสร้างไฟล์และเทคโนโลยีที่ใช้ในโปรเจกต์ (Project Overview & Tech Stack)

เอกสารนี้สรุปรายละเอียด **เทคโนโลยี/ผู้ให้บริการ (ค่ายต่างๆ)** ที่ใช้งานในระบบร้านอาหารดิจิทัล รวมถึง **หน้าที่ของไฟล์ทุกไฟล์ในโปรเจกต์** เพื่อใช้อ้างอิงและนำเสนอโปรเจกต์

---

## 🏢 1. ระบบต่างๆ ใช้เทคโนโลยี / ค่ายไหนบ้าง (Tech Stack & Providers)

### A. โครงสร้างพื้นฐานและการนำขึ้นระบบจริง (Cloud & Deployment)
| ส่วนงาน | ค่าย / ผู้ให้บริการ | รายละเอียดการใช้งาน |
|---|---|---|
| **ฐานข้อมูล (Database)** | **Supabase** (PostgreSQL 17) | ฐานข้อมูลหลักบน Cloud (Region: Singapore `ap-southeast-1`) เชื่อมต่อผ่าน Supavisor Session Pooler (IPv4) |
| **เซิร์ฟเวอร์หลังบ้าน (Backend Hosting)** | **Render** (Web Service - Free Tier) | รัน Express.js API ตลอด 24 ชม. (Region: Singapore) อัปเดตอัตโนมัติจาก GitHub |
| **เซิร์ฟเวอร์หน้าบ้าน (Frontend Hosting)** | **Vercel** (Hobby Plan) | โฮสต์หน้าเว็บ Vue/Vite แบบ Static CDN ความเร็วสูง พร้อม SPA Rewrite |
| **ซอร์สโค้ด & Auto-Deploy** | **GitHub** (`MaringGo/END-PJ`) | เก็บโค้ดและเชื่อมต่อ CI/CD ไปยัง Render และ Vercel (Push แล้วอัปเดตเว็บอัตโนมัติ) |
| **คอนเทนเนอร์ในเครื่อง (Local Dev)** | **Docker & Docker Compose** | ใช้จำลอง PostgreSQL 15, Backend และ Frontend สำหรับรัน/พัฒนาในเครื่อง |

### B. ระบบหน้าบ้าน (Frontend Technologies)
| ระบบย่อย | ค่าย / แพ็กเกจ | หน้าที่ |
|---|---|---|
| **แกนหลักเว็บ** | **Vue 3** + **Vite 5** | สร้าง UI แบบ SPA (Single Page Application) และ Build ไฟล์ให้โหลดไว |
| **ดีไซน์และคอมโพเนนต์** | **Tailwind CSS** + **daisyUI** + **Heroicons** | จัดหน้าเว็บ Responsive, ตาราง, ปุ่ม, Modal, Stepper และไอคอน |
| **จัดการหน้าเว็บ (Routing)** | **Vue Router 4** | จัดเส้นทาง URL และตรวจสอบสิทธิ์ (Role Guard) ก่อนเข้าแต่ละหน้า |
| **จัดการสถานะ (State)** | **Pinia** | เก็บสถานะ Login (`auth`) และตะกร้าสินค้า (`cart`) ร่วมกับ `localStorage` |
| **เชื่อมต่อ API** | **Axios** | ส่ง Request ไปยัง Backend พร้อมแนบ JWT Token อัตโนมัติ |
| **สร้างภาพ QR Code** | **qrcode** (npm) | แปลง PromptPay Payload เป็นรูป QR Code แสดงบนหน้าเว็บ |

### C. ระบบหลังบ้าน (Backend Technologies)
| ระบบย่อย | ค่าย / แพ็กเกจ | หน้าที่ |
|---|---|---|
| **รันไทม์ & เว็บเฟรมเวิร์ก** | **Node.js** + **Express.js** | รัน REST API Server และจัดการ Endpoint ทั้งหมด |
| **เชื่อมต่อฐานข้อมูล** | **pg (`node-postgres`)** | เชื่อมต่อ Pool ไปยัง PostgreSQL / Supabase |
| **ยืนยันตัวตน & ความปลอดภัย** | **jsonwebtoken (JWT)** + **bcrypt** + **cors** | เข้ารหัสรหัสผ่าน, ออก Token 7 วัน, และตรวจสอบสิทธิ์ 5 บทบาท |
| **ระบบชำระเงิน PromptPay** | **promptpay-qr** | สร้างรหัส EMVCo QR มาตรฐานธนาคารแห่งประเทศไทย พร้อมล็อกยอดเงินตามบิล |
| **ตรวจสลิปอัตโนมัติ (ทางเลือก)** | **SlipOK API** / **EasySlip API** | รองรับการเช็คสลิปจริง, เช็คยอดเงิน และกันสลิปซ้ำ (`trans_ref`) อัตโนมัติ |
| **ระบบผู้ช่วย AI (AI Chat)** | **Google Gemini API (`gemini-2.5-flash`)** + **Smart Local Engine** | ตอบคำถามลูกค้า/พนักงานจากข้อมูลสดในฐานข้อมูล (ใช้งานได้ทันทีแม้ยังไม่ใส่ API Key) |

---

## 📁 2. สรุปหน้าที่ของทุกไฟล์ในโปรเจกต์

### 📌 ระดับ Root (โฟลเดอร์หลัก `END-PJ/`)
| ไฟล์ | หน้าที่ |
|---|---|
| `README.md` | คู่มือหลักของโปรเจกต์, โครงสร้างฐานข้อมูล, วงจร 6 ขั้นตอน และรายการ API |
| `CHANGELOG.md` | บันทึกประวัติการปรับปรุงระบบ (วัตถุดิบ, จ่ายหลังทาน, รายรับรายวัน, ระบบชำระเงิน) |
| `DEPLOY.md` | คู่มือขั้นตอนการ Deploy ขึ้น Render, Vercel และ Supabase |
| `PROJECT_OVERVIEW.md` | ไฟล์สรุปหน้าที่ไฟล์และเทคโนโลยี/ค่ายที่ใช้ทั้งหมด (ไฟล์นี้) |
| `planPJ.md` | แผนงานและข้อกำหนดตั้งต้นของโปรเจกต์ |
| `render.yaml` | ไฟล์ Blueprint สำหรับตั้งค่า Web Service บน Render |
| `docker-compose.yml` | ไฟล์รัน Container 3 ตัว (`postgres`, `backend`, `frontend`) พร้อมกัน |
| `.gitignore` | กำหนดไฟล์ที่ไม่ต้องส่งขึ้น GitHub (เช่น `.env`, `node_modules`, `dist`) |

### 🐳 โฟลเดอร์ `docker/`
| ไฟล์ | หน้าที่ |
|---|---|
| `docker/Dockerfile.backend` | สูตรสร้าง Docker Image สำหรับฝั่ง Backend (Node 18 Alpine) |
| `docker/Dockerfile.frontend` | สูตร Build Vite และรัน Static Server (`serve`) สำหรับฝั่ง Frontend |

---

### ⚙️ โฟลเดอร์ `backend/` (ระบบหลังบ้าน)
| ไฟล์ | หน้าที่ |
|---|---|
| `backend/package.json` | รายชื่อไลบรารีของ Backend และสคริปต์ `start`, `dev`, `test` |
| `backend/.env` | ค่าความลับและตัวแปรเชื่อมต่อ (Supabase `DATABASE_URL`, `PROMPTPAY_ID`, `JWT_SECRET`) — *ไม่ขึ้น Git* |
| `backend/.env.example` | ไฟล์ตัวอย่างตัวแปรสภาพแวดล้อมสำหรับตั้งค่าเริ่มต้น |
| `backend/seed.js` | นำเข้าข้อมูลเริ่มต้น (ผู้ใช้ 5 สิทธิ์, หมวดหมู่, เมนู 7 รายการ+รูป, วัตถุดิบ 14 อย่าง, สูตรอาหาร 18 รายการ) |
| `backend/test_system.js` | ชุดทดสอบอัตโนมัติครบวงจร (รัน `npm test` ทดสอบ API จริงทั้งหมด 35 เคส) |
| `backend/src/server.js` | จุดเริ่มต้น Express Server, ตั้งค่า Pool ต่อ Supabase/Postgres, CORS, `/health` และรวม Routes |
| `backend/src/database/init.js` | สร้างตารางฐานข้อมูล 12 ตาราง, Migration คอลัมน์ใหม่ และ Auto-seed อัตโนมัติ |
| `backend/src/middleware/auth.js` | Middleware ตรวจ JWT Token (`authMiddleware`) และตรวจสิทธิ์ (`roleMiddleware`, `reportAccessMiddleware`) |
| `backend/src/routes/auth.js` | API สมัครสมาชิก, เข้าสู่ระบบ, ดู/แก้ไขโปรไฟล์ส่วนตัว |
| `backend/src/routes/products.js` | API จัดการเมนูอาหาร (รวม `image_url`) และหมวดหมู่อาหาร |
| `backend/src/routes/inventory.js` | API จัดการสต็อกวัตถุดิบ (เพิ่ม/ลบ/แก้ไขจำนวนทศนิยม, แจ้งเตือนของใกล้หมด, บันทึก `stock_logs`) |
| `backend/src/routes/orders.js` | API สร้างออเดอร์, ตัด/คืนวัตถุดิบตามสูตร, วงจร 6 ขั้นตอน, และ Guest Tracking |
| `backend/src/routes/payments.js` | API สร้าง Dynamic PromptPay QR, แจ้งชำระ+แนบ/ตรวจสลิป, ยืนยันปิดบิล (เดี่ยว & รวมโต๊ะ) |
| `backend/src/routes/reports.js` | API รายรับประจำวัน (เวลาไทย), แยก PromptPay/เงินสด, ดูบิลรายวัน, รายสัปดาห์/เดือน, เมนูขายดี |
| `backend/src/routes/ai.js` | API แชทผู้ช่วย AI ("น้องเชฟ AI") ดึงข้อมูลสดจากฐานข้อมูลพร้อมแยกสิทธิ์ตาม Role |

---

### 🖥️ โฟลเดอร์ `frontend/` (ระบบหน้าบ้าน)
| ไฟล์ | หน้าที่ |
|---|---|
| `frontend/package.json` | รายชื่อไลบรารี Frontend (`vue`, `pinia`, `axios`, `qrcode`, `daisyui`, `tailwindcss`) |
| `frontend/index.html` | ไฟล์ HTML หลักที่โหลดแอป Vue และกำหนดชื่อแท็บเบราว์เซอร์ |
| `frontend/vite.config.js` | ตั้งค่า Vite Dev Server (พอร์ต 3000) และ Proxy `/api` |
| `frontend/tailwind.config.js` | ตั้งค่า Tailwind CSS และธีมของ daisyUI |
| `frontend/postcss.config.js` | ตัวประมวลผล CSS (Tailwind + Autoprefixer) |
| `frontend/vercel.json` | กฎ Rewrite บน Vercel ให้ Vue Router กด Refresh ทุกหน้าได้โดยไม่ 404 |
| `frontend/.env` / `.env.example` | กำหนด URL ของ Backend (`VITE_API_URL`) |
| `frontend/public/_redirects` | กฎ SPA Redirect สำหรับ Netlify / Cloudflare Pages |
| `frontend/public/qr-payment.png` | รูป QR สำรอง (Fallback กรณีไม่ได้สร้างจาก Payload) |
| `frontend/public/images/menu/*.jpg` | รูปภาพประกอบเมนูอาหารทั้ง 7 เมนู (เก็บในโปรเจกต์ โหลดไว ไม่มีวันลิงก์เสีย) |
| `frontend/src/main.js` | จุดเริ่มต้นแอป Vue, โหลด Pinia และ Vue Router |
| `frontend/src/index.css` | ไฟล์นำเข้า Tailwind CSS |
| `frontend/src/App.vue` | โครงหลักของเว็บ (Navbar, เมนูตามสิทธิ์, ตะกร้ามุมขวาบน, ปุ่มแชท AI ลอยทุกหน้า) |
| `frontend/src/api/axios.js` | ตัวกลางเรียก Backend API พร้อมแนบ `Authorization: Bearer <token>` อัตโนมัติ |
| `frontend/src/router/index.js` | กำหนด Route ทั้งหมดและตรวจสิทธิ์ก่อนเข้าหน้า (เช่น Kitchen, Reports, Inventory) |
| `frontend/src/stores/auth.js` | Pinia Store เก็บสถานะ Login, ข้อมูลผู้ใช้ และ Token |
| `frontend/src/stores/cart.js` | Pinia Store จัดการตะกร้าสินค้า (เพิ่ม/ลด/ลบ/คำนวณราคารวม) |
| `frontend/src/components/PromptPayQr.vue` | คอมโพเนนต์วาด Dynamic PromptPay QR Code ล็อกยอดเงินอัตโนมัติ |
| `frontend/src/components/AiChatWidget.vue` | คอมโพเนนต์แชทบอท "น้องเชฟ AI" มุมขวาล่าง พร้อมการ์ดกดใส่ตะกร้าจากแชท |
| `frontend/src/views/Home.vue` | หน้าแรกของร้าน แนะนำร้านและปุ่มลัดดูเมนู/ติดตามออเดอร์ |
| `frontend/src/views/Products.vue` | หน้าแสดงรายการเมนูอาหารพร้อมรูปภาพ, ค้นหา, กรองหมวดหมู่ และกดใส่ตะกร้า |
| `frontend/src/views/Cart.vue` | หน้าตะกร้าสินค้า, เลือกโต๊ะ (`โต๊ะ 1-10` / `กลับบ้าน`) และสั่งอาหารแบบจ่ายหลังทาน |
| `frontend/src/views/Orders.vue` | หน้าติดตามสถานะ 6 ขั้นตอน (รองรับ Guest), แสดง QR ล็อกยอด และแนบรูปสลิปโอนเงิน |
| `frontend/src/views/Kitchen.vue` | หน้าจอห้องครัว & แคชเชียร์: แท็บ 6 ขั้นตอน, ดูสลิปที่ลูกค้าแนบ, ยืนยันรับเงิน, เช็คบิลรวมโต๊ะ |
| `frontend/src/views/Inventory.vue` | หน้าจัดการคลังวัตถุดิบ (เพิ่ม/ลบ/แก้ไขทศนิยม, ปุ่มด่วน +/-, ตัวกรองของใกล้หมด) |
| `frontend/src/views/MenuManager.vue` | หน้าจัดการเมนูอาหารสำหรับ Admin/Manager (เพิ่ม/แก้ไข/ลบเมนู และอัปโหลดรูปภาพ) |
| `frontend/src/views/Dashboard.vue` | หน้าแดชบอร์ดผู้ดูแล แสดงรายรับรวม, รายรับวันนี้, ยอดรอเช็คบิล และแยก PromptPay/เงินสด |
| `frontend/src/views/Reports.vue` | หน้ารายงานรายรับประจำวัน, กรองช่วงวันที่, ดูรายการบิลรายวัน, เมนูขายดี และสรุปรายสัปดาห์/เดือน |
| `frontend/src/views/Login.vue` | หน้าเข้าสู่ระบบ |
| `frontend/src/views/Register.vue` | หน้าสมัครสมาชิกใหม่ |
| `frontend/src/views/Profile.vue` | หน้าดูและแก้ไขข้อมูลส่วนตัว / เปลี่ยนรหัสผ่าน |

---

## 🛡️ 3. คำตอบเพิ่มเติม: ถ้าไม่สมัครสมาชิก (Guest) แล้วสั่งพร้อมกันหลายคน จะชนกันไหม?

**ไม่ชนกันครับ** เนื่องจาก:
1. ทุกออเดอร์ที่สั่งจะได้รับ **`order_code` เฉพาะตัว** (ไม่ซ้ำกันในฐานข้อมูล) ถึงแม้ไม่ได้ล็อกอิน (`user_id = null`)
2. เครื่องของลูกค้าแต่ละคนจะเก็บเฉพาะรายการ `order_code` ของเครื่องตัวเองไว้ใน `localStorage` (`guest_orders`) และดึงข้อมูลเฉพาะบิลของตัวเองเท่านั้น
3. **ข้อควรระวังเล็กน้อย:** หากคนละคนกดสั่งใน *หมายเลขโต๊ะเดียวกัน* (เช่น เผลอเลือก "โต๊ะ 1" ทั้งคู่) รายการจะยังคงแยกเป็นคนละบิลไม่ปนกัน แต่พนักงานในหน้าห้องครัวจะเห็นว่าเป็น 2 บิลของโต๊ะ 1 เหมือนกันครับ
