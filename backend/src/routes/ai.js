import express from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../server.js';

const router = express.Router();

const LOCAL_TS = "(o.created_at AT TIME ZONE current_setting('TIMEZONE') AT TIME ZONE 'Asia/Bangkok')";
const LOCAL_DATE = `${LOCAL_TS}::date`;
const TODAY_TH = "(NOW() AT TIME ZONE 'Asia/Bangkok')::date";

function extractOptionalUser(req) {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return { id: null, role: 'guest' };
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your_secret_key');
    return { id: decoded.id, username: decoded.username, role: decoded.role || 'customer' };
  } catch {
    return { id: null, role: 'guest' };
  }
}

function translateStatusTh(status) {
  const map = {
    pending: '1. รับออเดอร์แล้ว (รอยืนยัน)',
    confirmed: '2. ยืนยันออเดอร์แล้ว',
    preparing: '3. กำลังลงมือทำอาหาร',
    ready: '4. อาหารเสร็จ รอเสิร์ฟ',
    served: '5. เสิร์ฟสำเร็จ (พร้อมชำระเงิน)',
    completed: '6. ชำระเงินเรียบร้อยแล้ว',
    cancelled: 'ยกเลิกแล้ว'
  };
  return map[status] || status;
}

async function loadLiveContext(user, message) {
  const productsRes = await pool.query(`
    SELECT p.id, p.name, p.description, p.price, p.image_url, c.name AS category
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    ORDER BY p.id
  `);

  const context = {
    products: productsRes.rows.map(p => ({
      id: p.id,
      name: p.name,
      description: p.description,
      price: parseFloat(p.price),
      category: p.category || 'ทั่วไป',
      image_url: p.image_url || null
    })),
    tracked_orders: [],
    kitchen_queue: null,
    today_revenue: null,
    low_stock_items: null
  };

  // Track specific ORD- code if mentioned
  const codeMatch = String(message || '').match(/ORD-\d+/i);
  if (codeMatch) {
    const ordRes = await pool.query(
      `SELECT id, order_code, table_no, total_price, status, payment_status, created_at
       FROM orders WHERE UPPER(order_code) = UPPER($1) LIMIT 1`,
      [codeMatch[0]]
    );
    if (ordRes.rows.length > 0) {
      context.tracked_orders = ordRes.rows;
    }
  } else if (user.id) {
    const ordRes = await pool.query(
      `SELECT id, order_code, table_no, total_price, status, payment_status, created_at
       FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 3`,
      [user.id]
    );
    context.tracked_orders = ordRes.rows;
  }

  // Staff / Chef / Manager / Admin kitchen queue summary
  if (['admin', 'manager', 'chef', 'staff'].includes(user.role)) {
    const queueRes = await pool.query(`
      SELECT status, COUNT(*)::int AS count
      FROM orders
      WHERE status IN ('pending', 'confirmed', 'preparing', 'ready', 'served')
      GROUP BY status
    `);
    const counts = { pending: 0, confirmed: 0, preparing: 0, ready: 0, served: 0 };
    queueRes.rows.forEach(r => {
      counts[r.status] = r.count;
    });
    context.kitchen_queue = counts;
  }

  // Admin / Manager revenue and low-stock insights
  if (['admin', 'manager'].includes(user.role)) {
    const [paidRes, unpaidRes, invRes] = await Promise.all([
      pool.query(`
        SELECT COUNT(o.id)::int AS today_orders,
               COALESCE(SUM(o.total_price), 0) AS today_revenue
        FROM orders o
        WHERE o.payment_status = 'paid' AND ${LOCAL_DATE} = ${TODAY_TH}
      `),
      pool.query(`
        SELECT COUNT(o.id)::int AS unpaid_orders,
               COALESCE(SUM(o.total_price), 0) AS unpaid_amount
        FROM orders o
        WHERE o.payment_status != 'paid' AND o.status != 'cancelled' AND ${LOCAL_DATE} = ${TODAY_TH}
      `),
      pool.query(`
        SELECT name, quantity, unit, status
        FROM inventory
        WHERE status IN ('low_stock', 'out_of_stock') OR quantity <= low_stock_threshold
        ORDER BY quantity ASC
        LIMIT 8
      `)
    ]);

    context.today_revenue = {
      today_orders: paidRes.rows[0].today_orders,
      today_revenue: parseFloat(paidRes.rows[0].today_revenue || 0),
      unpaid_orders: unpaidRes.rows[0].unpaid_orders,
      unpaid_amount: parseFloat(unpaidRes.rows[0].unpaid_amount || 0)
    };
    context.low_stock_items = invRes.rows;
  }

  return context;
}

async function askGemini(message, history, context, user) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const safeContext = {
    user_role: user.role,
    menu: context.products.map(({ id, name, description, price, category }) => ({
      id,
      name,
      description,
      price,
      category
    })),
    tracked_orders: context.tracked_orders,
    ...(context.kitchen_queue ? { kitchen_queue: context.kitchen_queue } : {}),
    ...(context.today_revenue ? { today_revenue: context.today_revenue } : {}),
    ...(context.low_stock_items ? { low_stock_items: context.low_stock_items } : {})
  };

  const systemInstruction = `คุณคือ "น้องเชฟ AI" ผู้ช่วยอัจฉริยะประจำร้านอาหาร ตอบเป็นภาษาไทยอย่างสุภาพ เป็นกันเอง กระชับ และชัดเจน
กฎสำคัญ:
1. ตอบโดยอ้างอิงเฉพาะข้อมูลจริงใน JSON Context ด้านล่างเท่านั้น ห้ามแต่งชื่อเมนู ราคา ออเดอร์ หรือยอดเงินขึ้นเอง
2. ระบบร้านเป็นแบบรับประทานที่ร้าน (ชำระเงินหลังเสิร์ฟสำเร็จ) 6 ขั้นตอน: รับออเดอร์ -> ยืนยัน -> ลงมือทำ -> รอเสิร์ฟ -> เสิร์ฟสำเร็จ -> จ่ายตัง (PromptPay QR หรือ เงินสด)
3. ห้ามเปิดเผยยอดรายรับหรือข้อมูลวัตถุดิบให้ผู้ที่ role เป็น guest หรือ customer เด็ดขาด (role ปัจจุบันคือ ${user.role})
4. ตอบกลับเป็น JSON รูปแบบเดียวเท่านั้น: {"reply": "ข้อความตอบกลับ", "recommended_product_ids": [1, 2]} โดยใส่ id ของเมนูที่แนะนำใน recommended_product_ids (สูงสุด 4 เมนู หรือ [] ถ้าไม่เกี่ยวกับการแนะนำเมนู)

Context:
${JSON.stringify(safeContext)}`;

  const contents = [
    ...(Array.isArray(history) ? history.slice(-6) : []).map(h => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(h.text || '') }]
    })),
    { role: 'user', parts: [{ text: message }] }
  ];

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 700,
          responseMimeType: 'application/json'
        }
      })
    }
  );

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini API error (${resp.status}): ${errText}`);
  }

  const data = await resp.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) return null;

  const parsed = JSON.parse(rawText);
  return {
    reply: String(parsed.reply || ''),
    recommendedIds: Array.isArray(parsed.recommended_product_ids) ? parsed.recommended_product_ids : [],
    provider: 'gemini'
  };
}

function smartLocalReply(message, context, user) {
  const q = String(message || '').trim().toLowerCase();
  const products = context.products;

  // 1. Admin/Manager revenue query
  if (/(รายรับ|ยอดขาย|รายได้|ยอดเงินวันนี้|ขายได้เท่าไหร่)/.test(q)) {
    if (!['admin', 'manager'].includes(user.role)) {
      return {
        reply: 'ขออภัยครับ ข้อมูลรายรับของร้านสงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) และผู้จัดการ (Manager) เท่านั้นครับ',
        recommendedIds: [],
        provider: 'local'
      };
    }
    const r = context.today_revenue;
    return {
      reply: `📊 สรุปรายรับวันนี้:\n• ชำระเงินแล้ว: ${r.today_orders} บิล ยอดรวม ฿${r.today_revenue.toFixed(2)}\n• รอเช็คบิลวันนี้: ${r.unpaid_orders} ออเดอร์ (฿${r.unpaid_amount.toFixed(2)})\n\nดูรายละเอียดแยก PromptPay/เงินสดได้ที่หน้ารายงาน (/reports) ครับ`,
      recommendedIds: [],
      provider: 'local'
    };
  }

  // 2. Admin/Manager inventory low-stock query
  if (/(วัตถุดิบ|สต็อก|ของหมด|ใกล้หมด)/.test(q)) {
    if (!['admin', 'manager'].includes(user.role)) {
      return {
        reply: 'ขออภัยครับ ข้อมูลสต็อกวัตถุดิบสงวนสิทธิ์เฉพาะผู้ดูแลระบบและผู้จัดการเท่านั้นครับ (เมนูทุกจานของเราปรุงสดใหม่พร้อมเสิร์ฟครับ!)',
        recommendedIds: [],
        provider: 'local'
      };
    }
    const low = context.low_stock_items || [];
    if (low.length === 0) {
      return {
        reply: '✅ ตอนนี้วัตถุดิบทุกรายการอยู่ในเกณฑ์ปกติครับ ไม่มีรายการใกล้หมดหรือหมดสต็อก',
        recommendedIds: [],
        provider: 'local'
      };
    }
    const listText = low
      .map(i => `• ${i.name}: เหลือ ${Number(i.quantity)} ${i.unit} (${i.status === 'out_of_stock' ? 'หมดสต็อก!' : 'ใกล้หมด'})`)
      .join('\n');
    return {
      reply: `⚠️ พบวัตถุดิบที่ต้องเติมสต็อก ${low.length} รายการ:\n${listText}`,
      recommendedIds: [],
      provider: 'local'
    };
  }

  // 3. Kitchen queue query for staff/chef
  if (/(คิว|ห้องครัว|ออเดอร์ค้าง|รอทำ|รอเสิร์ฟ)/.test(q) && context.kitchen_queue) {
    const k = context.kitchen_queue;
    return {
      reply: `👨‍🍳 สถานะคิวในห้องครัวตอนนี้:\n• 1. รับออเดอร์ใหม่: ${k.pending} รายการ\n• 2. ยืนยันแล้ว: ${k.confirmed} รายการ\n• 3. กำลังลงมือทำ: ${k.preparing} รายการ\n• 4. อาหารเสร็จรอเสิร์ฟ: ${k.ready} รายการ\n• 5. เสิร์ฟแล้วรอเช็คบิล: ${k.served} รายการ`,
      recommendedIds: [],
      provider: 'local'
    };
  }

  // 4. Order tracking query
  if (/ord-\d+/i.test(q) || /(สถานะออเดอร์|ติดตามออเดอร์|อาหารถึงไหน|สั่งไปถึงไหน)/.test(q)) {
    if (context.tracked_orders.length === 0) {
      return {
        reply: 'หากต้องการเช็คสถานะออเดอร์ พิมพ์เลขที่คำสั่งซื้อ (เช่น ORD-17...) มาได้เลย หรือเข้าไปดูแบบเรียลไทม์ที่หน้า "ประวัติการสั่งซื้อ" (/orders) ครับ',
        recommendedIds: [],
        provider: 'local'
      };
    }
    const lines = context.tracked_orders.map(o =>
      `• ${o.order_code} (${o.table_no || 'ไม่ระบุโต๊ะ'}): ${translateStatusTh(o.status)} • ยอด ฿${Number(o.total_price).toFixed(2)}`
    );
    return {
      reply: `🧾 สถานะออเดอร์ล่าสุดของคุณ:\n${lines.join('\n')}`,
      recommendedIds: [],
      provider: 'local'
    };
  }

  // 5. Payment & ordering guide
  if (/(จ่าย|ชำระ|โอน|สแกน|พร้อมเพย์|promptpay|เงินสด|สลิป|สั่งยังไง|วิธีสั่ง)/.test(q)) {
    return {
      reply: '💳 ขั้นตอนการสั่งและชำระเงินของร้าน:\n1. เลือกเมนูใส่ตะกร้าแล้วระบุหมายเลขโต๊ะ (ยังไม่ต้องจ่ายตอนสั่ง)\n2. รอครัวปรุงและพนักงานเสิร์ฟขึ้นโต๊ะ (เช็คสถานะ 6 ขั้นตอนได้ที่หน้าออเดอร์)\n3. เมื่อเสิร์ฟสำเร็จแล้ว สามารถสแกน PromptPay QR (ล็อกยอดอัตโนมัติ) พร้อมแนบสลิป หรือแจ้งชำระด้วยเงินสดที่โต๊ะได้เลยครับ!',
      recommendedIds: [],
      provider: 'local'
    };
  }

  // 6. Budget search (e.g. งบ 100, ไม่เกิน 70)
  const budgetMatch = q.match(/(?:งบ|ไม่เกิน|ราคาไม่เกิน|มีเงิน)\s*(\d+)/);
  if (budgetMatch) {
    const budget = parseFloat(budgetMatch[1]);
    const affordable = products.filter(p => p.price <= budget).sort((a, b) => b.price - a.price);
    if (affordable.length === 0) {
      const minPrice = Math.min(...products.map(p => p.price));
      return {
        reply: `เมนูราคาเริ่มต้นของร้านอยู่ที่ ฿${minPrice.toFixed(2)} ครับ ลองเพิ่มงบอีกนิดดูเมนูแนะนำด้านล่างได้เลยครับ`,
        recommendedIds: products.slice(0, 3).map(p => p.id),
        provider: 'local'
      };
    }
    const topMatches = affordable.slice(0, 4);
    const list = topMatches.map(p => `• ${p.name} (฿${p.price.toFixed(2)})`).join('\n');
    return {
      reply: `💰 เมนูในงบไม่เกิน ฿${budget.toFixed(0)} แนะนำดังนี้ครับ:\n${list}\nกดปุ่ม "+ ใส่ตะกร้า" ด้านล่างได้เลย!`,
      recommendedIds: topMatches.map(p => p.id),
      provider: 'local'
    };
  }

  // 7. Category or ingredient search
  if (/(เครื่องดื่ม|น้ำ|ชา|หิวน้ำ|สดชื่น)/.test(q)) {
    const drinks = products.filter(p => p.category.includes('เครื่องดื่ม'));
    return {
      reply: `🥤 เมนูเครื่องดื่มสดชื่นของร้านมี ${drinks.length} รายการครับ กดสั่งจากด้านล่างได้เลย:`,
      recommendedIds: drinks.map(p => p.id),
      provider: 'local'
    };
  }
  if (/(ของหวาน|ขนม|หวาน|ตบท้าย|มะม่วง)/.test(q)) {
    const desserts = products.filter(p => p.category.includes('ของหวาน'));
    return {
      reply: '🥭 ของหวานยอดฮิตตบท้ายมื้ออาหาร ขอแนะนำเมนูนี้เลยครับ:',
      recommendedIds: desserts.map(p => p.id),
      provider: 'local'
    };
  }
  if (/(กับข้าว|ต้ม|ซดน้ำ|ไก่)/.test(q)) {
    const matched = products.filter(p => p.category.includes('กับข้าว') || p.name.includes('ไก่'));
    return {
      reply: '🍲 เมนูกับข้าวและซุปร้อนๆ แนะนำตามนี้ครับ:',
      recommendedIds: matched.slice(0, 4).map(p => p.id),
      provider: 'local'
    };
  }
  if (/(กุ้ง|ทะเล)/.test(q)) {
    const matched = products.filter(p => p.name.includes('กุ้ง') || (p.description || '').includes('กุ้ง'));
    return {
      reply: '🦐 เมนูกุ้งสดตัวโตๆ ของทางร้านมีให้เลือกตามนี้ครับ:',
      recommendedIds: matched.map(p => p.id),
      provider: 'local'
    };
  }
  if (/(หมู|กะเพรา|เผ็ด|จัดจ้าน)/.test(q)) {
    const matched = products.filter(p => p.name.includes('หมู') || p.name.includes('กะเพรา') || p.name.includes('ต้มยำ'));
    return {
      reply: '🌶️ สายรสจัดจ้าน / เมนูยอดนิยม แนะนำจานเด็ดเหล่านี้เลยครับ:',
      recommendedIds: matched.map(p => p.id),
      provider: 'local'
    };
  }
  if (/(ทั้งหมด|มีอะไรบ้าง|เมนูอะไร|ราคาเท่าไหร่)/.test(q)) {
    const lines = products.map(p => `• ${p.name} — ฿${p.price.toFixed(2)} (${p.category})`);
    return {
      reply: `📖 เมนูทั้งหมดของร้านตอนนี้ (${products.length} รายการ):\n${lines.join('\n')}`,
      recommendedIds: products.slice(0, 4).map(p => p.id),
      provider: 'local'
    };
  }
  if (/(แนะนำ|ขายดี|กินอะไรดี|อร่อย|เด็ด)/.test(q)) {
    const featured = products.slice(0, 4);
    return {
      reply: '⭐ เมนูซิกเนเจอร์ขายดีประจำร้าน ปรุงสดใหม่ทุกจาน แนะนำให้ลองเลยครับ:',
      recommendedIds: featured.map(p => p.id),
      provider: 'local'
    };
  }

  // Fallback keyword search across product names & descriptions
  const words = q.split(/\s+/).filter(w => w.length >= 2);
  const directMatches = products.filter(p =>
    words.some(w => p.name.toLowerCase().includes(w) || (p.description || '').toLowerCase().includes(w))
  );
  if (directMatches.length > 0) {
    return {
      reply: `🍽️ พบเมนูที่ตรงกับคำค้นหาของคุณ ${directMatches.length} รายการครับ:`,
      recommendedIds: directMatches.slice(0, 4).map(p => p.id),
      provider: 'local'
    };
  }

  // Greeting / Help fallback
  return {
    reply: 'สวัสดีครับ! ผมคือ "น้องเชฟ AI" ผู้ช่วยประจำร้านอาหาร 👨‍🍳\nคุณสามารถถามผมได้เลย เช่น:\n• "แนะนำเมนูขายดีหน่อย"\n• "มีเมนูเครื่องดื่ม / ของหวานอะไรบ้าง"\n• "งบ 80 บาท กินอะไรดี"\n• "วิธีจ่ายเงิน / เช็คสถานะออเดอร์"' +
      (['admin', 'manager'].includes(user.role) ? '\n• "รายรับวันนี้เท่าไหร่" / "วัตถุดิบไหนใกล้หมด"' : ''),
    recommendedIds: [],
    provider: 'local'
  };
}

// POST /api/ai/chat
router.post('/chat', async (req, res) => {
  const { message, history } = req.body || {};

  if (!message || !String(message).trim()) {
    return res.status(400).json({ error: 'กรุณาพิมพ์ข้อความ' });
  }

  const user = extractOptionalUser(req);

  try {
    const context = await loadLiveContext(user, message);

    let aiResult = null;
    if (process.env.GEMINI_API_KEY) {
      try {
        aiResult = await askGemini(String(message), history, context, user);
      } catch (geminiErr) {
        console.warn('Gemini fallback triggered:', geminiErr.message);
      }
    }

    if (!aiResult) {
      aiResult = smartLocalReply(String(message), context, user);
    }

    const recommendedSet = new Set((aiResult.recommendedIds || []).map(Number));
    const recommendedProducts = context.products.filter(p => recommendedSet.has(Number(p.id)));

    res.json({
      reply: aiResult.reply,
      recommended_products: recommendedProducts,
      provider: aiResult.provider,
      role: user.role
    });
  } catch (error) {
    console.error('AI chat error:', error);
    res.status(500).json({ error: 'ระบบ AI ขัดข้องชั่วคราว', details: error.message });
  }
});

export default router;
