const pool = require('../config/db');

exports.queue = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM orders
       WHERE payment_status='verified'
         AND kitchen_status NOT IN ('completed','cancelled')
       ORDER BY id ASC`
    );
    res.json(rows);
  } catch (err) { next(err); }
};

exports.updateStatus = async (req, res, next) => {
  try {
    const kitchenStatus = req.body.kitchen_status ?? req.body.status;
    if (!kitchenStatus) return res.status(400).json({ error: 'kitchen_status is required' });
    const { rows } = await pool.query(
      'UPDATE orders SET kitchen_status=$1 WHERE id=$2 RETURNING *',
      [kitchenStatus, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Order not found' });
    res.json(rows[0]);
  } catch (err) { next(err); }
};
