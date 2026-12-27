const pool = require('../config/db');
const { adjustOrderStock } = require('../services/inventoryService');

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
  const requestedQuantityById = new Map();
  for (const item of items) {
    const id = String(Number(item.id));
    requestedQuantityById.set(id, (requestedQuantityById.get(id) || 0) + Number(item.quantity));
  }
  if ([...requestedQuantityById.values()].some((quantity) => quantity > 2147483647)) {
    return res.status(400).json({ error: 'Order item quantity exceeds the supported limit' });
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
        `SELECT menu.id, menu.name, menu.name_am, menu.price_etb, menu.station, menu.prep_mins,
                stock.quantity AS stock_quantity, stock.status_override
         FROM menu_items menu
         LEFT JOIN menu_item_stock stock
           ON stock.menu_item_id = menu.id AND stock.venue_id = menu.venue_id
         WHERE menu.id = $1 AND menu.venue_id = $2 AND menu.available = TRUE
           AND (stock.menu_item_id IS NULL OR
             (stock.status_override IS DISTINCT FROM 'out' AND (stock.quantity IS NULL OR stock.quantity > 0)))`,
        [item.id, venueId]
      );
      if (!menuRows.length) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return res.status(400).json({ error: `Menu item ${item.id} is unavailable for this venue` });
      }
      const menuItem = menuRows[0];
      const quantity = Number(item.quantity);
      if (menuItem.stock_quantity !== null &&
        Number(menuItem.stock_quantity) < requestedQuantityById.get(String(menuItem.id))) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return res.status(400).json({
          error: `Only ${menuItem.stock_quantity} of ${menuItem.name} remain in stock`,
        });
      }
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
       WHERE id = $2 AND ($3::bigint IS NULL OR venue_id = $3)
         AND payment_status IN ('verified', 'paid')
         AND kitchen_status <> 'waiting_payment'
       RETURNING *`,
      [status, orderId, req.user.role === 'SUPER_ADMIN' ? null : req.user.venueId]
    );
    if (!rows.length) return res.status(409).json({ error: 'Order is unavailable or payment has not been verified' });
    return res.status(200).json(rows[0]);
  } catch (err) { return next(err); }
};

exports.updateCustomerOrder = async (req, res, next) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId < 1) return res.status(400).json({ error: 'A valid order id is required' });
  const { items } = req.body || {};
  if (req.body?.cancel === true) {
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
        return res.status(404).json({ error: 'Order not found or can no longer be cancelled' });
      }
      const order = orderRows[0];
      if (['verified', 'paid'].includes(String(order.payment_status).toLowerCase())) {
        const stockResult = await adjustOrderStock(client, {
          orderId,
          venueId: Number(order.venue_id),
          items: [],
          actorUserId: req.user.userId,
          note: 'Reservation released because the order was cancelled',
        });
        if (stockResult.error) {
          await client.query('ROLLBACK');
          transactionStarted = false;
          return res.status(409).json({ error: stockResult.error });
        }
      }
      const { rows } = await client.query(
        `UPDATE orders SET kitchen_status = 'cancelled' WHERE id = $1 RETURNING *`,
        [orderId]
      );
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
  }
  if (!Array.isArray(items) || !items.length || items.some((item) =>
    !/^\d+$/.test(String(item?.id ?? '')) || !Number.isInteger(Number(item?.quantity)) || Number(item.quantity) < 1
  )) {
    return res.status(400).json({ error: 'Each order item must include a valid menu item id and positive integer quantity' });
  }
  const requestedQuantityById = new Map();
  for (const item of items) {
    const id = String(Number(item.id));
    requestedQuantityById.set(id, (requestedQuantityById.get(id) || 0) + Number(item.quantity));
  }
  if ([...requestedQuantityById.values()].some((quantity) => quantity > 2147483647)) {
    return res.status(400).json({ error: 'Order item quantity exceeds the supported limit' });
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
    const { rows: oldItems } = await client.query(
      `SELECT menu_item_id AS id, SUM(quantity)::int AS quantity
       FROM order_items WHERE order_id = $1 AND menu_item_id IS NOT NULL
       GROUP BY menu_item_id`,
      [order.id]
    );
    const oldQuantities = new Map(oldItems.map((item) => [String(item.id), Number(item.quantity)]));
    const hasReservation = ['verified', 'paid'].includes(String(order.payment_status).toLowerCase());
    const canonicalItems = [];
    let subtotal = 0;
    for (const item of items) {
      const { rows: menuRows } = await client.query(
        `SELECT menu.id, menu.name, menu.name_am, menu.price_etb, menu.station, menu.prep_mins,
                stock.quantity AS stock_quantity, stock.status_override
         FROM menu_items menu
         LEFT JOIN menu_item_stock stock
           ON stock.menu_item_id = menu.id AND stock.venue_id = menu.venue_id
         WHERE menu.id = $1 AND menu.venue_id = $2 AND menu.available = TRUE`,
        [item.id, order.venue_id]
      );
      if (!menuRows.length) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return res.status(400).json({ error: `Menu item ${item.id} is unavailable for this venue` });
      }
      const menuItem = menuRows[0];
      const quantity = Number(item.quantity);
      const reservedQuantity = hasReservation ? oldQuantities.get(String(menuItem.id)) || 0 : 0;
      const stockAvailable = menuItem.stock_quantity === null
        ? Number.POSITIVE_INFINITY
        : Number(menuItem.stock_quantity) + reservedQuantity;
      const requestedQuantity = requestedQuantityById.get(String(menuItem.id));
      if ((menuItem.status_override === 'out' && requestedQuantity > reservedQuantity) ||
        requestedQuantity > stockAvailable) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return res.status(400).json({
          error: menuItem.status_override === 'out'
            ? `${menuItem.name} is marked out of stock`
            : `Only ${stockAvailable} of ${menuItem.name} remain available for this order`,
        });
      }
      const unitPrice = Number(menuItem.price_etb);
      subtotal += unitPrice * quantity;
      canonicalItems.push({
        id: String(menuItem.id), name: menuItem.name, name_am: menuItem.name_am,
        price_etb: unitPrice, quantity, station: menuItem.station,
        prep_mins: menuItem.prep_mins, note: typeof item.note === 'string' ? item.note.trim() : '',
      });
    }
    if (hasReservation) {
      const stockResult = await adjustOrderStock(client, {
        orderId: order.id,
        venueId: Number(order.venue_id),
        items: canonicalItems,
        actorUserId: req.user.userId,
        note: 'Order contents updated',
      });
      if (stockResult.error) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return res.status(409).json({ error: stockResult.error });
      }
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
