# 🚀 คู่มือการ Deploy ระบบขึ้นเซิร์ฟเวอร์จริง (ฟรีทั้งหมด)

สถาปัตยกรรมที่แนะนำเพื่อให้เปิดใช้งานเว็บได้ 24 ชั่วโมงโดยไม่ต้องรันบนเครื่องตัวเอง:

- **Database**: **Supabase** (Cloud PostgreSQL — เชื่อมต่อแล้วที่โปรเจกต์ `Project.MaringGo`)
- **Backend API (`backend/`)**: **Render** (ฟรี, เชื่อมผ่าน `render.yaml`)
- **Frontend Web (`frontend/`)**: **Vercel** (ฟรี, รองรับ Vue Router ผ่าน `vercel.json` / หรือใช้ Netlify/Cloudflare Pages ผ่าน `_redirects`)

---

## ขั้นตอนที่ 1: นำโค้ดขึ้น GitHub

ก่อนเริ่ม Deploy ต้องนำโค้ดล่าสุดจาก Branch `Update` ขึ้น GitHub ก่อน:

```bash
git push origin Update
```
*(หากต้องการให้ Deploy จาก Branch `main` ให้ Merge `Update` เข้า `main` แล้ว Push)*

---

## ขั้นตอนที่ 2: Deploy Backend บน Render

1. สมัครและเข้าสู่ระบบที่ [render.com](https://render.com) (แนะนำ Login ด้วย GitHub)
2. กด **New +** $\rightarrow$ **Web Service** (หรือเลือก **Blueprint** เพื่ออ่านค่าจาก [render.yaml](render.yaml) อัตโนมัติ)
3. เลือก Repository: `MaringGo/END-PJ` และ Branch: `Update` (หรือ `main`)
4. ตั้งค่าบริการ (หากไม่ได้ใช้ Blueprint):
   - **Root Directory**: `backend`
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: `Free`
   - **Health Check Path**: `/health`
5. ไปที่แท็บ **Environment Variables** แล้วเพิ่มตัวแปร:
   - `NODE_ENV` = `production`
   - `JWT_SECRET` = *(ตั้งรหัสลับยาวๆ แบบสุ่ม)*
   - `DATABASE_URL` = Connection String แบบ **Session pooler** จาก Supabase *(เพื่อรองรับ IPv4 และอย่าลืมแทนที่ `@` ในรหัสผ่านเป็น `%40`)*:
     ```text
     postgresql://postgres.wddighmgirzjurowlmol:[YOUR-URL-ENCODED-PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres
     ```
   - `CORS_ORIGIN` = `*` *(หรือเปลี่ยนเป็น URL ของ Vercel หลัง Deploy Frontend เสร็จ)*
6. กด **Create Web Service** รอจนสถานะเป็น **Live** แล้วคัดลอก URL ของ Backend ไว้ (เช่น `https://restaurant-backend-xxxx.onrender.com`)

> [!TIP]
> ทดสอบเปิด `https://your-backend.onrender.com/health` ในเบราว์เซอร์ ถ้าเห็น `{"status":"Backend is running","database":"connected"}` แปลว่า Backend เชื่อมต่อกับ Supabase สำเร็จแล้วครับ

---

## ขั้นตอนที่ 3: Deploy Frontend บน Vercel

1. สมัครและเข้าสู่ระบบที่ [vercel.com](https://vercel.com) (Login ด้วย GitHub)
2. กด **Add New...** $\rightarrow$ **Project** แล้วเลือก Repository `MaringGo/END-PJ`
3. ตั้งค่าโปรเจกต์:
   - **Root Directory**: กด Edit แล้วเลือก `frontend`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. เปิดหัวข้อ **Environment Variables** แล้วเพิ่ม:
   - **Key**: `VITE_API_URL`
   - **Value**: `https://your-backend.onrender.com/api` *(นำ URL จาก Render มาต่อท้ายด้วย `/api`)*
5. กด **Deploy** รอประมาณ 1 นาที จะได้ลิงก์เว็บไซต์จริงสำหรับใช้งานทันที (เช่น `https://restaurant-xxx.vercel.app`)

*(ทางเลือก: หลังได้ลิงก์ Vercel แล้ว สามารถกลับไปใส่ URL นั้นในตัวแปร `CORS_ORIGIN` ของ Render เพื่อจำกัดสิทธิ์เฉพาะเว็บของคุณได้)*

---

## 💡 เคล็ดลับเสริม (ป้องกันเซิร์ฟเวอร์ฟรีหลับ)

- **Render Free Tier** จะพักเซิร์ฟเวอร์หากไม่มีคนเข้าใช้งานเกิน 15 นาที (รอบแรกที่เปิดอาจรอ ~30–50 วินาที)
- **Supabase Free Tier** จะพักฐานข้อมูลหากไม่มีการใช้งานติดต่อกัน 7 วัน
- **วิธีแก้ไขฟรี:** สมัคร [uptimerobot.com](https://uptimerobot.com) (ฟรี) แล้วสร้าง Monitor แบบ HTTP(s) ยิงไปที่ `https://your-backend.onrender.com/health` ทุกๆ **10 นาที** (เนื่องจาก `/health` มีการคิวรี `SELECT 1` จึงช่วยปลุกทั้ง Render และ Supabase ให้อยู่ในสถานะพร้อมใช้งานตลอดเวลา)
