import express from 'express';
import { pool } from '../server.js';
import generatePayload from 'promptpay-qr';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();

const getPromptPayId = () => process.env.PROMPTPAY_ID || '0812345678';

/**
 * Settle a single order inside an active DB transaction, idempotently.
 */
async function settleOrderInTransaction(client, orderId, paymentStatus, method) {
  const orderRes = await client.query(
    'SELECT id, total_price, status, payment_status FROM orders WHERE id = $1 FOR UPDATE',
    [orderId]
  );

  if (orderRes.rows.length === 0) {
    return { notFound: true };
  }

  const order = orderRes.rows[0];

  // Idempotency guard: if already paid and completing again, do not insert duplicate payment_history
  if (order.payment_status === 'paid' && paymentStatus === 'completed') {
    const existingPay = await client.query(
      'SELECT * FROM payments WHERE order_id = $1 ORDER BY updated_at DESC, id DESC LIMIT 1',
      [orderId]
    );
    return {
      alreadyPaid: true,
      order,
      payment: existingPay.rows[0] || null
    };
  }

  const amount = parseFloat(order.total_price);

  let paymentResult = await client.query(`
    UPDATE payments
    SET payment_status = $2,
        payment_method = COALESCE($3, payment_method),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = (
      SELECT id FROM payments WHERE order_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1
    )
    RETURNING *
  `, [orderId, paymentStatus, method]);

  if (paymentResult.rows.length === 0) {
    paymentResult = await client.query(`
      INSERT INTO payments (order_id, payment_method, amount, payment_status)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `, [orderId, method, amount, paymentStatus]);
  }

  if (paymentStatus === 'completed') {
    await client.query(`
      UPDATE orders
      SET payment_status = 'paid', status = 'completed', updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `, [orderId]);

    await client.query(`
      UPDATE order_queue
      SET status = 'completed', updated_at = CURRENT_TIMESTAMP
      WHERE order_id = $1
    `, [orderId]);

    await client.query(`
      INSERT INTO payment_history (order_id, amount, payment_method, status)
      VALUES ($1, $2, $3, 'completed')
    `, [orderId, amount, method]);
  }

  return {
    alreadyPaid: false,
    order,
    payment: paymentResult.rows[0]
  };
}

// Get payment history (Staff/Manager/Admin) - declared before /:order_id
router.get('/history/all', authMiddleware, roleMiddleware(['admin', 'manager', 'staff']), async (req, res) => {
  try {
    const query = `
      SELECT id, order_id, amount, payment_method, status, created_at
      FROM payment_history
      ORDER BY created_at DESC
    `;
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch payment history', details: error.message });
  }
});

// Create combined PromptPay QR for multiple orders on the same table
router.post('/batch/create', authMiddleware, roleMiddleware(['admin', 'manager', 'staff']), async (req, res) => {
  const { order_ids } = req.body;

  if (!Array.isArray(order_ids) || order_ids.length === 0) {
    return res.status(400).json({ error: 'order_ids array is required' });
  }

  try {
    const ordersRes = await pool.query(
      `SELECT id, order_code, table_no, total_price, status, payment_status
       FROM orders
       WHERE id = ANY($1) AND payment_status != 'paid' AND status != 'cancelled'
       ORDER BY created_at ASC`,
      [order_ids]
    );

    if (ordersRes.rows.length === 0) {
      return res.status(404).json({ error: 'No unpaid orders found for settlement' });
    }

    const totalAmount = ordersRes.rows.reduce((sum, o) => sum + parseFloat(o.total_price), 0);
    const payload = generatePayload(getPromptPayId(), { amount: totalAmount });

    res.status(200).json({
      message: 'Combined QR code generated successfully',
      total_amount: totalAmount,
      qr_code: payload,
      orders: ordersRes.rows
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to generate combined payment QR', details: error.message });
  }
});

// Verify and settle multiple orders (Table Bill Consolidation - Staff/Manager/Admin only)
router.put('/batch/verify', authMiddleware, roleMiddleware(['admin', 'manager', 'staff']), async (req, res) => {
  const { order_ids, payment_method } = req.body;

  if (!Array.isArray(order_ids) || order_ids.length === 0) {
    return res.status(400).json({ error: 'order_ids array is required' });
  }

  const method = payment_method === 'cash' ? 'cash' : 'promptpay';
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    let settledCount = 0;
    let totalAmount = 0;

    for (const orderId of order_ids) {
      const outcome = await settleOrderInTransaction(client, orderId, 'completed', method);
      if (!outcome.notFound && !outcome.alreadyPaid) {
        settledCount++;
        totalAmount += parseFloat(outcome.order.total_price);
      }
    }

    await client.query('COMMIT');

    res.json({
      message: `Settled ${settledCount} order(s) successfully`,
      settled_count: settledCount,
      total_amount: totalAmount
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(error);
    res.status(500).json({ error: 'Failed to settle combined orders', details: error.message });
  } finally {
    client.release();
  }
});

// Get payment for order
router.get('/:order_id', async (req, res) => {
  const { order_id } = req.params;
  try {
    const query = `
      SELECT id, order_id, payment_method, qr_code, amount, payment_status, created_at
      FROM payments
      WHERE order_id = $1
      ORDER BY created_at DESC
      LIMIT 1
    `;
    const result = await pool.query(query, [order_id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Payment not found' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch payment', details: error.message });
  }
});

// Create payment (generate Dynamic PromptPay QR payload with exact order amount)
router.post('/create/:order_id', async (req, res) => {
  const { order_id } = req.params;

  try {
    const orderQuery = 'SELECT id, total_price, status, payment_status FROM orders WHERE id = $1';
    const orderResult = await pool.query(orderQuery, [order_id]);

    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const order = orderResult.rows[0];
    const amount = parseFloat(order.total_price);
    const payload = generatePayload(getPromptPayId(), { amount });

    // Check if an active unpaid payment record exists
    const existingPayment = await pool.query(
      'SELECT * FROM payments WHERE order_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1',
      [order_id]
    );

    if (existingPayment.rows.length > 0 && existingPayment.rows[0].payment_status !== 'completed') {
      const existing = existingPayment.rows[0];
      if (existing.qr_code && parseFloat(existing.amount) === amount) {
        return res.status(200).json({
          message: 'QR code fetched successfully',
          payment: existing
        });
      }
      const updated = await pool.query(
        `UPDATE payments SET qr_code = $2, amount = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`,
        [existing.id, payload, amount]
      );
      return res.status(200).json({
        message: 'QR code updated successfully',
        payment: updated.rows[0]
      });
    }

    const paymentQuery = `
      INSERT INTO payments (order_id, payment_method, qr_code, amount, payment_status)
      VALUES ($1, 'promptpay', $2, $3, 'pending')
      RETURNING *
    `;
    const paymentResult = await pool.query(paymentQuery, [order_id, payload, amount]);

    res.status(201).json({
      message: 'QR code generated successfully',
      payment: paymentResult.rows[0]
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create payment', details: error.message });
  }
});

// Customer notifies staff of payment / requests bill check (does NOT mark order paid)
router.post('/:order_id/notify', async (req, res) => {
  const { order_id } = req.params;
  const { payment_method } = req.body;
  const method = payment_method === 'cash' ? 'cash' : 'promptpay';

  try {
    const orderRes = await pool.query(
      'SELECT id, total_price, status, payment_status FROM orders WHERE id = $1',
      [order_id]
    );
    if (orderRes.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const order = orderRes.rows[0];
    if (order.status === 'cancelled') {
      return res.status(400).json({ error: 'Cannot pay a cancelled order' });
    }
    if (order.payment_status === 'paid') {
      return res.status(200).json({ message: 'Order is already paid', already_paid: true });
    }

    const amount = parseFloat(order.total_price);
    const qrPayload = method === 'promptpay' ? generatePayload(getPromptPayId(), { amount }) : null;

    let paymentRes = await pool.query(`
      UPDATE payments
      SET payment_status = 'awaiting_verification',
          payment_method = $2,
          qr_code = COALESCE(qr_code, $3),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = (
        SELECT id FROM payments WHERE order_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1
      )
      RETURNING *
    `, [order_id, method, qrPayload]);

    if (paymentRes.rows.length === 0) {
      paymentRes = await pool.query(`
        INSERT INTO payments (order_id, payment_method, qr_code, amount, payment_status)
        VALUES ($1, $2, $3, $4, 'awaiting_verification')
        RETURNING *
      `, [order_id, method, qrPayload, amount]);
    }

    res.json({
      message: 'Payment notification sent to staff for verification',
      payment: paymentRes.rows[0]
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to notify payment', details: error.message });
  }
});

// Verify and confirm payment (Staff/Manager/Admin only — closes bill & marks order paid/completed)
router.put('/:order_id/verify', authMiddleware, roleMiddleware(['admin', 'manager', 'staff']), async (req, res) => {
  const { order_id } = req.params;
  const { payment_status, payment_method } = req.body;

  if (!payment_status) {
    return res.status(400).json({ error: 'Payment status is required' });
  }

  const method = payment_method === 'cash' ? 'cash' : 'promptpay';
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const outcome = await settleOrderInTransaction(client, order_id, payment_status, method);

    if (outcome.notFound) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Order not found' });
    }

    await client.query('COMMIT');

    res.json({
      message: outcome.alreadyPaid ? 'Payment already completed' : 'Payment status updated successfully',
      already_paid: outcome.alreadyPaid,
      payment: outcome.payment
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(error);
    res.status(500).json({ error: 'Failed to verify payment', details: error.message });
  } finally {
    client.release();
  }
});

export default router;
