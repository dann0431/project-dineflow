const pool = require('../config/db');

exports.create = async (req, res, next) => {
  try {
    const b = req.body;
    const venueId = b.venue_id ?? b.venueId ?? b.restaurantId ?? 1;
    const location = b.location && typeof b.location === 'object' ? b.location : {};
    const tableNumber = b.table_number ?? location.tableNumber ?? null;
    const customerName = b.customer_name ?? b.customer?.name ?? b.customerName ?? null;
    const customerContact = b.customer_contact ?? b.customer?.phone ?? b.customerContact ?? null;
    const orderType = b.order_type ?? location.orderType ?? null;
    const paymentMethod = b.payment_method ?? b.paymentMethod ?? null;
    const source = b.source ?? 'Customer';
    const items = Array.isArray(b.items) ? b.items : [];
    const total = b.total_etb ?? b.total ?? 0;
    const { rows } = await pool.query(
      `INSERT INTO orders
       (venue_id, table_number, order_type, location, customer_name, customer_contact, payment_method, source, items, total_etb, payment_status, kitchen_status)
       VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9::jsonb,$10,'pending','waiting_payment') RETURNING *`,
      [venueId, tableNumber, orderType, JSON.stringify(location), customerName, customerContact,
       paymentMethod, source, JSON.stringify(items), total]
    );
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
};

exports.listAll = async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM orders ORDER BY id DESC');
    res.json(rows);
  } catch (err) { next(err); }
};

exports.myOrders = async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    const { rows } = await pool.query(
      `SELECT * FROM orders WHERE customer_name = $1 OR customer_contact = $1 ORDER BY id DESC`,
      [req.user.email || req.user.userId]
    );
    res.json(rows);
  } catch (err) { next(err); }
};
