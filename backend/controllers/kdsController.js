const pool = require('../config/db');

function getStaffContext(req, res) {
  const venueId = Number(req.user.venueId);
  const userId = Number(req.user.userId);
  if (!Number.isInteger(venueId) || venueId < 1 || !Number.isInteger(userId) || userId < 1) {
    res.status(403).json({ error: 'A venue-assigned kitchen account is required' });
    return null;
  }
  return { venueId, userId };
}

exports.queue = async (req, res, next) => {
  try {
    const venueId = Number(req.user.venueId);
    let query = `SELECT * FROM orders
                 WHERE payment_status='verified'
                   AND kitchen_status NOT IN ('completed','cancelled')`;
    const params = [];
    if (req.user.role !== 'SUPER_ADMIN') {
      if (!Number.isInteger(venueId) || venueId < 1) {
        return res.status(403).json({ error: 'A venue-assigned kitchen account is required' });
      }
      query += ' AND venue_id = $1';
      params.push(venueId);
    }
    query += ' ORDER BY id ASC';
    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (err) { next(err); }
};

exports.attendance = async (req, res, next) => {
  const context = getStaffContext(req, res);
  if (!context) return;
  try {
    const { rows } = await pool.query(
      `SELECT id, venue_id, user_id, check_in_at, check_out_at, status
       FROM shift_attendance
       WHERE venue_id = $1 AND user_id = $2
         AND (check_in_at >= date_trunc('day', NOW()) OR check_out_at IS NULL)
       ORDER BY check_in_at DESC`,
      [context.venueId, context.userId]
    );
    const shiftResult = await pool.query(
      `SELECT s.id, s.venue_id, s.staff_name, s.role, s.station, s.start_time, s.end_time, s.status
       FROM shifts s
       JOIN users u ON u.id = $2
       WHERE s.venue_id = $1 AND s.status = 'active'
         AND lower(trim(s.staff_name)) = lower(trim(u.name))
       ORDER BY s.start_time ASC
       LIMIT 1`,
      [context.venueId, context.userId]
    );
    res.json({
      records: rows,
      active: rows.find((row) => !row.check_out_at) || null,
      shift: shiftResult.rows[0] || null,
    });
  } catch (err) { next(err); }
};

exports.checkIn = async (req, res, next) => {
  const context = getStaffContext(req, res);
  if (!context) return;
  try {
    const { rows } = await pool.query(
      `INSERT INTO shift_attendance (venue_id, user_id, status)
       VALUES ($1, $2, 'PRESENT')
       ON CONFLICT (venue_id, user_id) WHERE check_out_at IS NULL DO NOTHING
       RETURNING id, venue_id, user_id, check_in_at, check_out_at, status`,
      [context.venueId, context.userId]
    );
    if (!rows.length) return res.status(409).json({ error: 'You are already checked in' });
    return res.status(201).json(rows[0]);
  } catch (err) { return next(err); }
};

exports.checkOut = async (req, res, next) => {
  const context = getStaffContext(req, res);
  if (!context) return;
  try {
    const { rows } = await pool.query(
      `UPDATE shift_attendance
       SET check_out_at = NOW()
       WHERE venue_id = $1 AND user_id = $2 AND check_out_at IS NULL
       RETURNING id, venue_id, user_id, check_in_at, check_out_at, status`,
      [context.venueId, context.userId]
    );
    if (!rows.length) return res.status(409).json({ error: 'You are not currently checked in' });
    return res.json(rows[0]);
  } catch (err) { return next(err); }
};

exports.updateStatus = async (req, res, next) => {
  try {
    const kitchenStatus = req.body.kitchen_status ?? req.body.status;
    if (!['queued', 'preparing', 'ready', 'completed', 'cancelled'].includes(String(kitchenStatus || '').toLowerCase())) {
      return res.status(400).json({ error: 'kitchen_status must be queued, preparing, ready, completed, or cancelled' });
    }
    const venueId = Number(req.user.venueId);
    let query = 'UPDATE orders SET kitchen_status=$1 WHERE id=$2';
    const params = [String(kitchenStatus).toLowerCase(), req.params.id];
    if (req.user.role !== 'SUPER_ADMIN') {
      if (!Number.isInteger(venueId) || venueId < 1) {
        return res.status(403).json({ error: 'A venue-assigned kitchen account is required' });
      }
      query += ' AND venue_id=$3';
      params.push(venueId);
    }
    query += ' RETURNING *';
    const { rows } = await pool.query(query, params);
    if (!rows.length) return res.status(404).json({ error: 'Order not found' });
    res.json(rows[0]);
  } catch (err) { next(err); }
};
