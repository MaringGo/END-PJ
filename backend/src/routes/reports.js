import express from 'express';
import { pool } from '../server.js';
import { reportAccessMiddleware } from '../middleware/auth.js';

const router = express.Router();

// Convert stored timestamp to Asia/Bangkok local time regardless of DB session timezone
const LOCAL_TS = "(o.created_at AT TIME ZONE current_setting('TIMEZONE') AT TIME ZONE 'Asia/Bangkok')";
const LOCAL_DATE = `${LOCAL_TS}::date`;
const TODAY_TH = "(NOW() AT TIME ZONE 'Asia/Bangkok')::date";

const PAYMENT_METHOD_JOIN = `
  LEFT JOIN LATERAL (
    SELECT p.payment_method, p.updated_at AS paid_at
    FROM payments p
    WHERE p.order_id = o.id AND p.payment_status = 'completed'
    ORDER BY p.updated_at DESC, p.id DESC
    LIMIT 1
  ) pay ON TRUE
`;

// Get daily sales / revenue report (Admin/Manager only)
router.get('/sales', reportAccessMiddleware, async (req, res) => {
  const { startDate, endDate } = req.query;

  try {
    let query = `
      SELECT 
        TO_CHAR(${LOCAL_DATE}, 'YYYY-MM-DD') as date,
        COUNT(o.id)::int as order_count,
        COALESCE(SUM(o.total_price), 0) as total_revenue,
        COALESCE(AVG(o.total_price), 0) as avg_order_value,
        COALESCE(SUM(CASE WHEN pay.payment_method = 'promptpay' THEN o.total_price ELSE 0 END), 0) as promptpay_revenue,
        COALESCE(SUM(CASE WHEN pay.payment_method = 'cash' THEN o.total_price ELSE 0 END), 0) as cash_revenue
      FROM orders o
      ${PAYMENT_METHOD_JOIN}
      WHERE o.payment_status = 'paid'
    `;

    const params = [];

    if (startDate) {
      query += ` AND ${LOCAL_DATE} >= $${params.length + 1}::date`;
      params.push(startDate);
    }

    if (endDate) {
      query += ` AND ${LOCAL_DATE} <= $${params.length + 1}::date`;
      params.push(endDate);
    }

    query += ` GROUP BY ${LOCAL_DATE} ORDER BY ${LOCAL_DATE} DESC`;

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch sales report', details: error.message });
  }
});

// Get detailed daily revenue breakdown & bills for a specific date (YYYY-MM-DD)
router.get('/daily/:date', reportAccessMiddleware, async (req, res) => {
  const { date } = req.params;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
  }

  try {
    const summaryQuery = `
      SELECT 
        COUNT(o.id)::int as order_count,
        COALESCE(SUM(o.total_price), 0) as total_revenue,
        COALESCE(AVG(o.total_price), 0) as avg_order_value,
        COALESCE(SUM(CASE WHEN pay.payment_method = 'promptpay' THEN o.total_price ELSE 0 END), 0) as promptpay_revenue,
        COALESCE(SUM(CASE WHEN pay.payment_method = 'cash' THEN o.total_price ELSE 0 END), 0) as cash_revenue
      FROM orders o
      ${PAYMENT_METHOD_JOIN}
      WHERE o.payment_status = 'paid'
        AND ${LOCAL_DATE} = $1::date
    `;

    const ordersQuery = `
      SELECT 
        o.id,
        o.order_code,
        o.table_no,
        o.total_price,
        o.status,
        o.payment_status,
        COALESCE(pay.payment_method, 'promptpay') as payment_method,
        TO_CHAR(${LOCAL_TS}, 'HH24:MI') as time_th,
        o.created_at,
        COALESCE(
          json_agg(
            json_build_object(
              'product_name', p.name,
              'quantity', oi.quantity,
              'price', oi.price
            )
          ) FILTER (WHERE oi.id IS NOT NULL), '[]'
        ) as items
      FROM orders o
      ${PAYMENT_METHOD_JOIN}
      LEFT JOIN order_items oi ON o.id = oi.order_id
      LEFT JOIN products p ON oi.product_id = p.id
      WHERE o.payment_status = 'paid'
        AND ${LOCAL_DATE} = $1::date
      GROUP BY o.id, pay.payment_method, o.created_at
      ORDER BY o.created_at DESC
    `;

    const [summaryRes, ordersRes] = await Promise.all([
      pool.query(summaryQuery, [date]),
      pool.query(ordersQuery, [date])
    ]);

    res.json({
      date,
      summary: summaryRes.rows[0],
      orders: ordersRes.rows
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch daily breakdown', details: error.message });
  }
});

// Get weekly summary (Admin/Manager only)
router.get('/summary/weekly', reportAccessMiddleware, async (req, res) => {
  try {
    const query = `
      SELECT 
        TO_CHAR(DATE_TRUNC('week', ${LOCAL_TS})::date, 'YYYY-MM-DD') as week_start,
        COUNT(o.id)::int as order_count,
        COALESCE(SUM(o.total_price), 0) as total_revenue,
        COALESCE(AVG(o.total_price), 0) as avg_order_value
      FROM orders o
      WHERE o.payment_status = 'paid'
      GROUP BY DATE_TRUNC('week', ${LOCAL_TS})::date
      ORDER BY week_start DESC
      LIMIT 12
    `;

    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch weekly summary', details: error.message });
  }
});

// Get monthly summary (Admin/Manager only)
router.get('/summary/monthly', reportAccessMiddleware, async (req, res) => {
  try {
    const query = `
      SELECT 
        TO_CHAR(DATE_TRUNC('month', ${LOCAL_TS})::date, 'YYYY-MM-DD') as month_start,
        COUNT(o.id)::int as order_count,
        COALESCE(SUM(o.total_price), 0) as total_revenue,
        COALESCE(AVG(o.total_price), 0) as avg_order_value
      FROM orders o
      WHERE o.payment_status = 'paid'
      GROUP BY DATE_TRUNC('month', ${LOCAL_TS})::date
      ORDER BY month_start DESC
      LIMIT 12
    `;

    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch monthly summary', details: error.message });
  }
});

// Get top products (Admin/Manager only)
router.get('/products/top', reportAccessMiddleware, async (req, res) => {
  try {
    const query = `
      SELECT 
        p.id,
        p.name,
        SUM(oi.quantity)::int as total_sold,
        SUM(oi.quantity * oi.price) as total_revenue
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      JOIN orders o ON oi.order_id = o.id
      WHERE o.payment_status = 'paid'
      GROUP BY p.id, p.name
      ORDER BY total_sold DESC
      LIMIT 10
    `;

    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch top products', details: error.message });
  }
});

// Get analytics summary (Admin/Manager only)
router.get('/analytics/summary', reportAccessMiddleware, async (req, res) => {
  try {
    const overallQuery = `
      SELECT
        COUNT(o.id)::int AS total_orders,
        COALESCE(SUM(o.total_price), 0) AS total_revenue
      FROM orders o
      WHERE o.payment_status = 'paid'
    `;

    const todayPaidQuery = `
      SELECT
        COUNT(o.id)::int AS today_orders,
        COALESCE(SUM(o.total_price), 0) AS today_revenue,
        COALESCE(SUM(CASE WHEN pay.payment_method = 'promptpay' THEN o.total_price ELSE 0 END), 0) AS today_promptpay_revenue,
        COALESCE(SUM(CASE WHEN pay.payment_method = 'cash' THEN o.total_price ELSE 0 END), 0) AS today_cash_revenue
      FROM orders o
      ${PAYMENT_METHOD_JOIN}
      WHERE o.payment_status = 'paid'
        AND ${LOCAL_DATE} = ${TODAY_TH}
    `;

    const todayUnpaidQuery = `
      SELECT
        COUNT(o.id)::int AS today_unpaid_orders,
        COALESCE(SUM(o.total_price), 0) AS today_unpaid_amount
      FROM orders o
      WHERE o.payment_status != 'paid'
        AND o.status != 'cancelled'
        AND ${LOCAL_DATE} = ${TODAY_TH}
    `;

    const [overallRes, todayPaidRes, todayUnpaidRes] = await Promise.all([
      pool.query(overallQuery),
      pool.query(todayPaidQuery),
      pool.query(todayUnpaidQuery)
    ]);

    res.json({
      total_orders: overallRes.rows[0].total_orders,
      total_revenue: overallRes.rows[0].total_revenue,
      today_orders: todayPaidRes.rows[0].today_orders,
      today_revenue: todayPaidRes.rows[0].today_revenue,
      today_promptpay_revenue: todayPaidRes.rows[0].today_promptpay_revenue,
      today_cash_revenue: todayPaidRes.rows[0].today_cash_revenue,
      today_unpaid_orders: todayUnpaidRes.rows[0].today_unpaid_orders,
      today_unpaid_amount: todayUnpaidRes.rows[0].today_unpaid_amount
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch analytics', details: error.message });
  }
});

export default router;
