const pool = require('../config/db');
const { adjustOrderStock } = require('../services/inventoryService');

exports.verifyPayment = async (req, res, next) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId < 1) {
    return res.status(400).json({ error: 'A valid order id is required' });
  }
  const venueId = req.user.role === 'SUPER_ADMIN' ? null : Number(req.user.venueId);
  if (req.user.role !== 'SUPER_ADMIN' && (!Number.isInteger(venueId) || venueId < 1)) {
    return res.status(403).json({ error: 'No venue is assigned to this account' });
  }

  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const { rows: orderRows } = await client.query(
      `SELECT * FROM orders
       WHERE id = $1 AND ($2::bigint IS NULL OR venue_id = $2)
       FOR UPDATE`,
      [orderId, venueId]
    );
    if (!orderRows.length) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ error: 'Order not found for this venue' });
    }
    const order = orderRows[0];
    if (['verified', 'paid'].includes(String(order.payment_status).toLowerCase())) {
      await client.query('COMMIT');
      transactionStarted = false;
      return res.json(order);
    }
    if (String(order.kitchen_status).toLowerCase() === 'cancelled') {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(409).json({ error: 'A cancelled order cannot be payment-verified' });
    }

    const { rows: orderItems } = await client.query(
      `SELECT menu_item_id AS id, item_name AS name, SUM(quantity)::int AS quantity
       FROM order_items
       WHERE order_id = $1 AND menu_item_id IS NOT NULL
       GROUP BY menu_item_id, item_name
       ORDER BY menu_item_id`,
      [orderId]
    );
    const stockItems = orderItems.length ? orderItems
      : (Array.isArray(order.items) ? order.items : []).map((item) => ({
        id: item.id, name: item.name, quantity: item.quantity,
      }));
    const stockResult = await adjustOrderStock(client, {
      orderId,
      venueId: Number(order.venue_id),
      items: stockItems,
      actorUserId: req.user.userId,
      note: 'Order payment verified',
    });
    if (stockResult.error) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(409).json({ error: stockResult.error });
    }

    const { rows } = await client.query(
      `UPDATE orders SET payment_status = 'verified',
       kitchen_status = CASE WHEN kitchen_status = 'waiting_payment' THEN 'queued' ELSE kitchen_status END
       WHERE id = $1 RETURNING *`,
      [orderId]
    );
    await client.query('COMMIT');
    transactionStarted = false;
    return res.json(rows[0]);
  } catch (err) {
    if (client && transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        return next(rollbackError);
      }
    }
    return next(err);
  } finally {
    if (client) client.release();
  }
};

exports.dispatchKds = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `UPDATE orders SET kitchen_status='queued'
       WHERE id=$1 AND payment_status IN ('verified', 'paid')
         AND kitchen_status NOT IN ('waiting_payment', 'completed', 'cancelled')
       RETURNING *`,
      [req.params.id]
    );
    if (!rows.length) return res.status(409).json({ error: 'Order is unavailable or payment has not been verified' });
    res.json(rows[0]);
  } catch (err) { next(err); }
};

exports.listShifts = async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM shifts ORDER BY id ASC');
    res.json(rows);
  } catch (err) { next(err); }
};

exports.createShift = async (req, res, next) => {
  try {
    const b = req.body;
    if (!b.staff_name && !b.name) return res.status(400).json({ error: 'Staff name is required' });
    const { rows } = await pool.query(
      `INSERT INTO shifts (venue_id, staff_name, role, start_time, end_time, status)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [b.venue_id ?? b.venueId ?? 1, b.staff_name ?? b.name, b.role ?? null,
       b.start_time ?? null, b.end_time ?? null, b.status ?? 'active']
    );
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
};

exports.analytics = async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT COUNT(*)::int AS order_count,
             COALESCE(SUM(total_etb),0)::numeric AS revenue,
             COUNT(*) FILTER (WHERE payment_status='pending')::int AS pending_payments
      FROM orders
    `);
    res.json(rows[0]);
  } catch (err) { next(err); }
};
