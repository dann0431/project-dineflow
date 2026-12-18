const pool = require('../config/db');

exports.create = async (req, res, next) => {
  const b = req.body || {};
  const venueId = b.venue_id ?? b.venueId ?? b.restaurantId ?? 1;
  const location = b.location && typeof b.location === 'object' ? b.location : {};
  const tableNumber = b.table_number ?? location.tableNumber ?? null;
  const customerName = b.customer_name ?? b.customer?.name ?? b.customerName ?? null;
  const customerContact = b.customer_contact ?? b.customer?.phone ?? b.customer?.email ?? b.customerContact ?? null;
  const orderType = b.order_type ?? location.orderType ?? null;
  const paymentMethod = b.payment_method ?? b.paymentMethod ?? null;
  const source = b.source ?? 'Customer';
  const items = Array.isArray(b.items) ? b.items : [];
  const total = Number(b.total_etb ?? b.total);

  if (!items.length) return res.status(400).json({ error: 'At least one order item is required' });
  if (!Number.isFinite(total) || total < 0) return res.status(400).json({ error: 'A valid total_etb is required' });
  for (const item of items) {
    const quantity = Number(item.quantity);
    const price = Number(item.price_etb ?? item.price);
    if (!item.name || !Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(price) || price < 0) {
      return res.status(400).json({ error: 'Each order item must have a name, positive quantity, and valid price' });
    }
  }

  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const { rows } = await client.query(
      `INSERT INTO orders
       (customer_id, venue_id, table_number, order_type, location, customer_name, customer_contact, payment_method, source, items, total_etb, payment_status, kitchen_status)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10::jsonb,$11,'pending','waiting_payment') RETURNING *`,
      [req.user.userId, venueId, tableNumber, orderType, JSON.stringify(location), customerName,
        customerContact, paymentMethod, source, JSON.stringify(items), total]
    );
    const order = rows[0];

    for (const item of items) {
      const { rows: menuRows } = await client.query(
        'SELECT id FROM menu_items WHERE id = $1 AND venue_id = $2 LIMIT 1',
        [/^\d+$/.test(String(item.id ?? '')) ? item.id : null, venueId]
      );
      await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price_etb, note, station)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [order.id, menuRows[0]?.id ?? null, item.name, Number(item.quantity),
          Number(item.price_etb ?? item.price), item.note ?? null, item.station ?? null]
      );
    }

    await client.query('COMMIT');
    transactionStarted = false;
    return res.status(201).json(order);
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

exports.listAll = async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM orders ORDER BY id DESC');
    res.json(rows);
  } catch (err) { next(err); }
};

exports.myOrders = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM orders WHERE customer_id = $1 ORDER BY id DESC',
      [req.user.userId]
    );
    res.json(rows);
  } catch (err) { next(err); }
};
