const pool = require('../config/db');
const {
  STOCK_STATUS_SQL,
  getStockStatus,
  persistStockAlert,
} = require('../services/inventoryService');

function resolveVenueId(req, res, requestedValue, displayMode = false) {
  const requestedVenueId = requestedValue === undefined || requestedValue === null || requestedValue === ''
    ? null
    : Number(requestedValue);
  if (requestedVenueId !== null && (!Number.isInteger(requestedVenueId) || requestedVenueId < 1)) {
    res.status(400).json({ error: 'venue_id must be a positive integer' });
    return null;
  }
  if (displayMode) {
    if (requestedVenueId === null) {
      res.status(400).json({ error: 'A venue_id is required' });
      return null;
    }
    const configuredVenueId = Number(process.env.KDS_LOCAL_DISPLAY_VENUE_ID || 1);
    if (!Number.isInteger(configuredVenueId) || configuredVenueId < 1) {
      res.status(500).json({ error: 'KDS_LOCAL_DISPLAY_VENUE_ID must be a positive integer' });
      return null;
    }
    if (requestedVenueId !== configuredVenueId) {
      res.status(403).json({ error: 'Venue access denied for this local display' });
      return null;
    }
    return requestedVenueId;
  }
  if (req.user?.role === 'SUPER_ADMIN') {
    if (requestedVenueId === null) {
      res.status(400).json({ error: 'A venue_id is required' });
      return null;
    }
    return requestedVenueId;
  }
  const venueId = Number(req.user?.venueId);
  if (!Number.isInteger(venueId) || venueId < 1) {
    res.status(403).json({ error: 'No venue is assigned to this account' });
    return null;
  }
  if (requestedVenueId !== null && requestedVenueId !== venueId) {
    res.status(403).json({ error: 'Venue access denied' });
    return null;
  }
  return venueId;
}

async function listForVenue(venueId, db = pool) {
  const { rows } = await db.query(
    `SELECT menu.id, menu.venue_id, menu.name, menu.name_am, menu.category, menu.station,
            menu.price_etb, menu.prep_mins, menu.available AS menu_available,
            (menu.available AND (
              stock.menu_item_id IS NULL OR
              (stock.status_override IS DISTINCT FROM 'out' AND
               (stock.quantity IS NULL OR stock.quantity > 0))
            )) AS available,
            stock.quantity AS stock_quantity, stock.low_threshold,
            ${STOCK_STATUS_SQL} AS stock_status
     FROM menu_items menu
     LEFT JOIN menu_item_stock stock
       ON stock.menu_item_id = menu.id AND stock.venue_id = menu.venue_id
     WHERE menu.venue_id = $1
     ORDER BY menu.name ASC, menu.id ASC`,
    [venueId]
  );
  return rows;
}

exports.listAdmin = async (req, res, next) => {
  const venueId = resolveVenueId(req, res, req.query.venue_id);
  if (!venueId) return;
  try {
    return res.json(await listForVenue(venueId));
  } catch (err) {
    return next(err);
  }
};

exports.listKds = async (req, res, next) => {
  const venueId = resolveVenueId(req, res, req.query.venue_id);
  if (!venueId) return;
  try {
    return res.json(await listForVenue(venueId));
  } catch (err) {
    return next(err);
  }
};

exports.listDisplay = async (req, res, next) => {
  const venueId = resolveVenueId(req, res, req.query.venue_id, true);
  if (!venueId) return;
  try {
    return res.json(await listForVenue(venueId));
  } catch (err) {
    return next(err);
  }
};

exports.movements = async (req, res, next) => {
  const venueId = resolveVenueId(req, res, req.query.venue_id);
  if (!venueId) return;
  try {
    const { rows } = await pool.query(
      `SELECT id, venue_id, menu_item_id, menu_item_name, order_id,
              quantity_change, quantity_after, created_at
       FROM stock_movements
       WHERE venue_id = $1 AND movement_type = 'deduction'
       ORDER BY created_at DESC, id DESC
       LIMIT 20`,
      [venueId]
    );
    return res.json(rows);
  } catch (err) {
    return next(err);
  }
};

exports.alerts = async (req, res, next) => {
  const venueId = resolveVenueId(req, res, req.query.venue_id);
  if (!venueId) return;
  try {
    const { rows } = await pool.query(
      `SELECT id, venue_id, menu_item_id, menu_item_name, alert_type,
              stock_quantity, created_at
       FROM stock_alerts
       WHERE venue_id = $1 AND acknowledged_at IS NULL
       ORDER BY created_at DESC, id DESC
       LIMIT 50`,
      [venueId]
    );
    return res.json(rows);
  } catch (err) {
    return next(err);
  }
};

exports.acknowledgeAlert = async (req, res, next) => {
  const alertId = Number(req.params.id);
  const venueId = resolveVenueId(req, res, req.body?.venue_id ?? req.query.venue_id);
  if (!venueId) return;
  if (!Number.isSafeInteger(alertId) || alertId < 1) {
    return res.status(400).json({ error: 'A valid stock alert id is required' });
  }
  try {
    const { rows } = await pool.query(
      `UPDATE stock_alerts
       SET acknowledged_at = COALESCE(acknowledged_at, NOW())
       WHERE id = $1 AND venue_id = $2
       RETURNING id, acknowledged_at`,
      [alertId, venueId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Stock alert not found for this venue' });
    return res.json(rows[0]);
  } catch (err) {
    return next(err);
  }
};

async function restock(req, res, next, displayMode = false) {
  const menuItemId = Number(req.params.id);
  const quantity = Number(req.body?.quantity);
  const lowThreshold = req.body?.low_threshold === undefined
    ? null
    : Number(req.body.low_threshold);
  const venueId = resolveVenueId(req, res, req.body?.venue_id, displayMode);
  if (!venueId) return;
  if (!Number.isInteger(menuItemId) || menuItemId < 1) {
    return res.status(400).json({ error: 'A valid menu item id is required' });
  }
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 2147483647) {
    return res.status(400).json({ error: 'quantity must be a positive integer' });
  }
  if (lowThreshold !== null && (!Number.isInteger(lowThreshold) || lowThreshold < 0 || lowThreshold > 2147483647)) {
    return res.status(400).json({ error: 'low_threshold must be a non-negative integer' });
  }

  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const { rows: menuRows } = await client.query(
      'SELECT id, name FROM menu_items WHERE id = $1 AND venue_id = $2 FOR SHARE',
      [menuItemId, venueId]
    );
    if (!menuRows.length) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ error: 'Menu item not found for this venue' });
    }
    const { rows: stockRows } = await client.query(
      `INSERT INTO menu_item_stock (menu_item_id, venue_id, quantity, low_threshold, status_override)
       VALUES ($1, $2, $3, COALESCE($4, 5), NULL)
       ON CONFLICT (menu_item_id) DO UPDATE
       SET quantity = COALESCE(menu_item_stock.quantity, 0) + EXCLUDED.quantity,
           low_threshold = COALESCE($4, menu_item_stock.low_threshold),
           status_override = NULL,
           updated_at = NOW()
       RETURNING quantity, low_threshold`,
      [menuItemId, venueId, quantity, lowThreshold]
    );
    const stock = stockRows[0];
    const stockStatus = getStockStatus({
      quantity: stock.quantity,
      lowThreshold: stock.low_threshold,
      statusOverride: null,
    });
    const adminNotified = await persistStockAlert(client, {
      venueId,
      menuItemId,
      actorUserId: req.user?.userId || null,
      name: menuRows[0].name,
      status: stockStatus,
      quantity: stock.quantity,
    });
    await client.query(
      `INSERT INTO stock_movements
       (venue_id, menu_item_id, menu_item_name, actor_user_id, movement_type,
        quantity_change, quantity_after, status_after, note)
       VALUES ($1, $2, $3, $4, 'restock', $5, $6, $7, 'Manual restock')`,
      [venueId, menuItemId, menuRows[0].name, req.user?.userId || null, quantity, stock.quantity, stockStatus]
    );
    await client.query('COMMIT');
    transactionStarted = false;
    const items = await listForVenue(venueId, client);
    const item = items.find((entry) => Number(entry.id) === menuItemId);
    return res.status(200).json({
      ...item,
      admin_notified: adminNotified && ['low', 'out'].includes(stockStatus),
    });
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
}

async function updateKdsStatus(req, res, next, displayMode = false) {
  const menuItemId = Number(req.params.id);
  const requestedStatus = String(req.body?.stock_status || '').toLowerCase();
  const venueId = resolveVenueId(req, res, req.body?.venue_id ?? req.query.venue_id, displayMode);
  if (!venueId) return;
  if (!Number.isInteger(menuItemId) || menuItemId < 1) {
    return res.status(400).json({ error: 'A valid menu item id is required' });
  }
  if (!['full', 'low', 'out'].includes(requestedStatus)) {
    return res.status(400).json({ error: 'stock_status must be full, low, or out' });
  }

  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const { rows: menuRows } = await client.query(
      `SELECT menu.id, menu.name, stock.menu_item_id AS stock_item_id,
              stock.quantity, stock.low_threshold, stock.status_override
       FROM menu_items menu
       LEFT JOIN menu_item_stock stock
         ON stock.menu_item_id = menu.id AND stock.venue_id = menu.venue_id
       WHERE menu.id = $1 AND menu.venue_id = $2
       FOR UPDATE OF menu`,
      [menuItemId, venueId]
    );
    if (!menuRows.length) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ error: 'Menu item not found for this venue' });
    }
    const existing = menuRows[0];
    if (existing.quantity === 0 && requestedStatus !== 'out') {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(409).json({ error: 'Restock this item before marking it available or low.' });
    }
    const statusOverride = requestedStatus === 'full' ? null : requestedStatus;
    const { rows: stockRows } = await client.query(
      `INSERT INTO menu_item_stock (menu_item_id, venue_id, quantity, status_override)
       VALUES ($1, $2, NULL, $3)
       ON CONFLICT (menu_item_id) DO UPDATE
       SET status_override = EXCLUDED.status_override, updated_at = NOW()
       RETURNING quantity, low_threshold, status_override`,
      [menuItemId, venueId, statusOverride]
    );
    const stock = stockRows[0];
    const stockStatus = getStockStatus({
      quantity: stock.quantity,
      lowThreshold: stock.low_threshold,
      statusOverride: stock.status_override,
    });
    const adminNotified = await persistStockAlert(client, {
      venueId,
      menuItemId,
      actorUserId: req.user?.userId || null,
      name: existing.name,
      status: stockStatus,
      quantity: stock.quantity,
    });
    await client.query(
      `INSERT INTO stock_movements
       (venue_id, menu_item_id, menu_item_name, actor_user_id, movement_type,
        quantity_change, quantity_after, status_after, note)
       VALUES ($1, $2, $3, $4, 'status', 0, $5, $6, $7)`,
      [venueId, menuItemId, existing.name, req.user?.userId || null,
        stock.quantity, stockStatus, `KDS stock status set to ${requestedStatus}`]
    );
    await client.query('COMMIT');
    transactionStarted = false;
    const items = await listForVenue(venueId, client);
    const item = items.find((entry) => Number(entry.id) === menuItemId);
    return res.json({ ...item, admin_notified: adminNotified && ['low', 'out'].includes(stockStatus) });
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
}

exports.restock = (req, res, next) => restock(req, res, next);
exports.restockKds = (req, res, next) => restock(req, res, next);
exports.restockDisplay = (req, res, next) => restock(req, res, next, true);
exports.updateKdsStatus = (req, res, next) => updateKdsStatus(req, res, next);
exports.updateDisplayStatus = (req, res, next) => updateKdsStatus(req, res, next, true);
