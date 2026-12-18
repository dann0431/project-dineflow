const pool = require('../config/db');

exports.verifyPayment = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `UPDATE orders SET payment_status='verified',
       kitchen_status=CASE WHEN kitchen_status='waiting_payment' THEN 'queued' ELSE kitchen_status END
       WHERE id=$1 RETURNING *`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Order not found' });
    res.json(rows[0]);
  } catch (err) { next(err); }
};

exports.dispatchKds = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `UPDATE orders SET kitchen_status='queued' WHERE id=$1 RETURNING *`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Order not found' });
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
