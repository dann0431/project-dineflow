const pool = require('../config/db');

exports.create = async (req, res, next) => {
  const b = req.body || {};
  const venueId = Number(b.venue_id ?? b.venueId);
  const location = b.location && typeof b.location === 'object' ? b.location : {};
  const tableNumber = b.table_number ?? location.tableNumber ?? null;
  const customerName = b.customer_name ?? b.customer?.name ?? b.customerName ?? null;
  const customerContact = b.customer_contact ?? b.customer?.phone ?? b.customer?.email ?? b.customerContact ?? null;
  const orderType = b.order_type ?? location.orderType ?? null;
  const paymentMethod = b.payment_method ?? b.paymentMethod ?? null;
  const source = b.source ?? 'Customer';
  const items = Array.isArray(b.items) ? b.items : [];

  if (!Number.isInteger(venueId) || venueId < 1) return res.status(400).json({ error: 'A valid venue_id is required' });
  if (!['TAKEAWAY', 'DINE_IN', 'ROOM_SERVICE'].includes(String(orderType || '').toUpperCase())) {
    return res.status(400).json({ error: 'order_type must be TAKEAWAY, DINE_IN, or ROOM_SERVICE' });
  }
  if (!items.length) return res.status(400).json({ error: 'At least one order item is required' });
  for (const item of items) {
    const quantity = Number(item.quantity);
    if (!/^\d+$/.test(String(item.id ?? '')) || !Number.isInteger(quantity) || quantity < 1) {
      return res.status(400).json({ error: 'Each order item must include a valid menu item id and positive integer quantity' });
    }
  }

  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const { rows: venueRows } = await client.query(
      'SELECT open, tax_rate, service_charge_rate FROM venues WHERE id = $1 FOR SHARE',
      [venueId]
    );
    if (!venueRows.length) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ error: 'Venue not found' });
    }
    if (!venueRows[0].open) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(400).json({ error: 'This venue is currently closed' });
    }

    const canonicalItems = [];
    let subtotal = 0;
    for (const item of items) {
      const { rows: menuRows } = await client.query(
        `SELECT id, name, name_am, price_etb, station, prep_mins
         FROM menu_items WHERE id = $1 AND venue_id = $2 AND available = TRUE`,
        [item.id, venueId]
      );
      if (!menuRows.length) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return res.status(400).json({ error: `Menu item ${item.id} is unavailable for this venue` });
      }
      const menuItem = menuRows[0];
      const quantity = Number(item.quantity);
      const unitPrice = Number(menuItem.price_etb);
      subtotal += unitPrice * quantity;
      canonicalItems.push({
        id: String(menuItem.id),
        name: menuItem.name,
        name_am: menuItem.name_am,
        price_etb: unitPrice,
        quantity,
        station: menuItem.station,
        prep_mins: menuItem.prep_mins,
        note: typeof item.note === 'string' ? item.note.trim() : '',
      });
    }
    const taxRate = Number(venueRows[0].tax_rate || 0) / 100;
    const serviceRate = Number(venueRows[0].service_charge_rate || 0) / 100;
    const serviceCharge = ['DINE_IN', 'ROOM_SERVICE'].includes(String(orderType).toUpperCase());
    const total = Math.round(subtotal + subtotal * taxRate + (serviceCharge ? subtotal * serviceRate : 0));
    const { rows } = await client.query(
      `INSERT INTO orders
       (customer_id, venue_id, table_number, order_type, location, customer_name, customer_contact, payment_method, source, items, total_etb, payment_status, kitchen_status)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10::jsonb,$11,'pending','waiting_payment') RETURNING *`,
      [req.user.userId, venueId, tableNumber, String(orderType).toUpperCase(), JSON.stringify(location), customerName,
        customerContact, paymentMethod, source, JSON.stringify(canonicalItems), total]
    );
    const order = rows[0];

    for (const item of canonicalItems) {
      await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price_etb, note, station)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [order.id, item.id, item.name, item.quantity, item.price_etb, item.note, item.station]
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
    const venueId = req.user.role === 'SUPER_ADMIN' ? null : Number(req.user.venueId);
    if (req.user.role !== 'SUPER_ADMIN' && (!Number.isInteger(venueId) || venueId < 1)) {
      return res.status(403).json({ error: 'No venue is assigned to this account' });
    }
    const { rows } = await pool.query(
      'SELECT * FROM orders WHERE ($1::bigint IS NULL OR venue_id = $1) ORDER BY id DESC',
      [venueId]
    );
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

exports.updateStatus = async (req, res, next) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId < 1) return res.status(400).json({ error: 'A valid order id is required' });
  const statuses = ['queued', 'preparing', 'ready', 'completed', 'cancelled'];
  const status = String(req.body?.kitchen_status ?? req.body?.status ?? '').toLowerCase();
  if (!statuses.includes(status)) {
    return res.status(400).json({ error: `kitchen_status must be one of: ${statuses.join(', ')}` });
  }
  if (req.user.role !== 'SUPER_ADMIN' &&
    (!Number.isInteger(Number(req.user.venueId)) || Number(req.user.venueId) < 1)) {
    return res.status(403).json({ error: 'No venue is assigned to this account' });
  }
  try {
    const { rows } = await pool.query(
      `UPDATE orders SET kitchen_status = $1
       WHERE id = $2 AND ($3::bigint IS NULL OR venue_id = $3) RETURNING *`,
      [status, orderId, req.user.role === 'SUPER_ADMIN' ? null : req.user.venueId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Order not found' });
    return res.status(200).json(rows[0]);
  } catch (err) { return next(err); }
};

exports.updateCustomerOrder = async (req, res, next) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId < 1) return res.status(400).json({ error: 'A valid order id is required' });
  const { items } = req.body || {};
  if (req.body?.cancel === true) {
    try {
      const { rows } = await pool.query(
        `UPDATE orders SET kitchen_status = 'cancelled'
         WHERE id = $1 AND customer_id = $2 AND kitchen_status IN ('waiting_payment', 'queued')
         RETURNING *`,
        [orderId, req.user.userId]
      );
      if (!rows.length) return res.status(404).json({ error: 'Order not found or can no longer be cancelled' });
      return res.status(200).json(rows[0]);
    } catch (err) { return next(err); }
  }
  if (!Array.isArray(items) || !items.length || items.some((item) =>
    !/^\d+$/.test(String(item?.id ?? '')) || !Number.isInteger(Number(item?.quantity)) || Number(item.quantity) < 1
  )) {
    return res.status(400).json({ error: 'Each order item must include a valid menu item id and positive integer quantity' });
  }
  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const { rows: orderRows } = await client.query(
      `SELECT * FROM orders WHERE id = $1 AND customer_id = $2
       AND kitchen_status IN ('waiting_payment', 'queued') FOR UPDATE`,
      [orderId, req.user.userId]
    );
    if (!orderRows.length) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ error: 'Order not found or can no longer be changed' });
    }
    const order = orderRows[0];
    const canonicalItems = [];
    let subtotal = 0;
    for (const item of items) {
      const { rows: menuRows } = await client.query(
        `SELECT id, name, name_am, price_etb, station, prep_mins
         FROM menu_items WHERE id = $1 AND venue_id = $2 AND available = TRUE`,
        [item.id, order.venue_id]
      );
      if (!menuRows.length) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return res.status(400).json({ error: `Menu item ${item.id} is unavailable for this venue` });
      }
      const menuItem = menuRows[0];
      const quantity = Number(item.quantity);
      const unitPrice = Number(menuItem.price_etb);
      subtotal += unitPrice * quantity;
      canonicalItems.push({
        id: String(menuItem.id), name: menuItem.name, name_am: menuItem.name_am,
        price_etb: unitPrice, quantity, station: menuItem.station,
        prep_mins: menuItem.prep_mins, note: typeof item.note === 'string' ? item.note.trim() : '',
      });
    }
    const { rows: venueRows } = await client.query(
      'SELECT tax_rate, service_charge_rate FROM venues WHERE id = $1',
      [order.venue_id]
    );
    if (!venueRows.length) throw new Error('Order venue no longer exists');
    const tax = subtotal * Number(venueRows[0].tax_rate || 0) / 100;
    const service = ['DINE_IN', 'ROOM_SERVICE'].includes(String(order.order_type).toUpperCase())
      ? subtotal * Number(venueRows[0].service_charge_rate || 0) / 100 : 0;
    const total = Math.round(subtotal + tax + service);
    const { rows } = await client.query(
      `UPDATE orders SET items = $1::jsonb, total_etb = $2 WHERE id = $3 RETURNING *`,
      [JSON.stringify(canonicalItems), total, order.id]
    );
    await client.query('DELETE FROM order_items WHERE order_id = $1', [order.id]);
    for (const item of canonicalItems) {
      await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price_etb, note, station)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [order.id, item.id, item.name, item.quantity, item.price_etb, item.note, item.station]
      );
    }
    await client.query('COMMIT');
    transactionStarted = false;
    return res.status(200).json(rows[0]);
  } catch (err) {
    if (client && transactionStarted) {
      try { await client.query('ROLLBACK'); } catch (rollbackError) { return next(rollbackError); }
    }
    return next(err);
  } finally {
    if (client) client.release();
  }
};
