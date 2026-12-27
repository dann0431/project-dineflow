const STOCK_STATUS_SQL = `CASE
  WHEN stock.menu_item_id IS NULL THEN 'untracked'
  WHEN stock.status_override = 'out' OR stock.quantity = 0 THEN 'out'
  WHEN stock.status_override = 'low'
    OR (stock.quantity IS NOT NULL AND stock.quantity <= stock.low_threshold) THEN 'low'
  ELSE 'full'
END`;

function getStockStatus({ tracked = true, quantity, lowThreshold = 5, statusOverride }) {
  if (!tracked) return 'untracked';
  const hasQuantity = quantity !== null && quantity !== undefined;
  if (statusOverride === 'out' || (hasQuantity && Number(quantity) === 0)) return 'out';
  if (statusOverride === 'low' || (quantity !== null && quantity !== undefined && Number(quantity) <= Number(lowThreshold))) {
    return 'low';
  }
  return 'full';
}

async function persistStockAlert(client, { venueId, menuItemId, actorUserId, name, status, quantity }) {
  if (!['low', 'out'].includes(status)) return false;
  await client.query('SAVEPOINT stock_alert_actor_compat');
  try {
    await client.query(
      `INSERT INTO stock_alerts
       (venue_id, menu_item_id, actor_user_id, menu_item_name, alert_type, stock_quantity)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (venue_id, menu_item_id, alert_type)
         WHERE acknowledged_at IS NULL
       DO NOTHING`,
      [venueId, menuItemId, actorUserId || null, name, status, quantity ?? null]
    );
  } catch (error) {
    if (error.code !== '42703' || !/actor_user_id/i.test(error.message)) throw error;
    await client.query('ROLLBACK TO SAVEPOINT stock_alert_actor_compat');
    await client.query(
      `INSERT INTO stock_alerts
       (venue_id, menu_item_id, menu_item_name, alert_type, stock_quantity)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (venue_id, menu_item_id, alert_type)
         WHERE acknowledged_at IS NULL
       DO NOTHING`,
      [venueId, menuItemId, name, status, quantity ?? null]
    );
  }
  await client.query('RELEASE SAVEPOINT stock_alert_actor_compat');
  return true;
}

function stockConflict(message) {
  return { error: message };
}

async function adjustOrderStock(client, { orderId, venueId, items, actorUserId, note }) {
  const targets = new Map();
  for (const item of items) {
    const id = Number(item.id);
    const quantity = Number(item.quantity);
    if (!Number.isInteger(id) || id < 1 || !Number.isInteger(quantity) || quantity < 1) continue;
    const current = targets.get(id) || { quantity: 0, name: item.name || `Menu item ${id}` };
    current.quantity += quantity;
    targets.set(id, current);
  }

  const { rows: reservedRows } = await client.query(
    `SELECT menu_item_id,
            (-(SUM(quantity_change) FILTER (WHERE movement_type IN ('deduction', 'order_release'))))::int AS quantity
     FROM stock_movements
     WHERE order_id = $1 AND menu_item_id IS NOT NULL
     GROUP BY menu_item_id`,
    [orderId]
  );
  const reserved = new Map(reservedRows.map((row) => [Number(row.menu_item_id), Number(row.quantity)]));
  const itemIds = [...new Set([...targets.keys(), ...reserved.keys()])].sort((a, b) => a - b);

  for (const menuItemId of itemIds) {
    const target = targets.get(menuItemId)?.quantity || 0;
    const previous = reserved.get(menuItemId) || 0;
    const reservationDelta = target - previous;
    if (!reservationDelta) continue;

    const { rows } = await client.query(
      `SELECT stock.menu_item_id, stock.quantity, stock.status_override, stock.low_threshold, menu.name
       FROM menu_item_stock stock
       JOIN menu_items menu ON menu.id = stock.menu_item_id
       WHERE stock.menu_item_id = $1 AND stock.venue_id = $2
       FOR UPDATE OF stock`,
      [menuItemId, venueId]
    );
    if (!rows.length) continue;
    const stock = rows[0];
    const previousStatus = getStockStatus({
      tracked: Boolean(stock.menu_item_id),
      quantity: stock.quantity,
      lowThreshold: stock.low_threshold,
      statusOverride: stock.status_override,
    });
    if (reservationDelta > 0 && stock.status_override === 'out') {
      return stockConflict(`${stock.name} is marked out of stock.`);
    }
    if (stock.quantity === null) {
      if (reservationDelta > 0 && stock.status_override === 'out') {
        return stockConflict(`${stock.name} is marked out of stock.`);
      }
      continue;
    }

    let updated;
    if (reservationDelta > 0) {
      const result = await client.query(
        `UPDATE menu_item_stock
         SET quantity = quantity - $1, updated_at = NOW()
         WHERE menu_item_id = $2 AND venue_id = $3
           AND quantity >= $1 AND status_override IS DISTINCT FROM 'out'
         RETURNING quantity, low_threshold, status_override`,
        [reservationDelta, menuItemId, venueId]
      );
      if (!result.rows.length) {
        return stockConflict(`Not enough stock for ${stock.name}; ${stock.quantity} remaining.`);
      }
      updated = result.rows[0];
    } else {
      const result = await client.query(
        `UPDATE menu_item_stock
         SET quantity = quantity + $1, updated_at = NOW()
         WHERE menu_item_id = $2 AND venue_id = $3
         RETURNING quantity, low_threshold, status_override`,
        [-reservationDelta, menuItemId, venueId]
      );
      updated = result.rows[0];
    }

    const status = getStockStatus({
      quantity: updated.quantity,
      lowThreshold: updated.low_threshold,
      statusOverride: updated.status_override,
    });
    if (status !== previousStatus && ['low', 'out'].includes(status)) {
      await persistStockAlert(client, {
        venueId,
        menuItemId,
        actorUserId,
        name: targets.get(menuItemId)?.name || stock.name,
        status,
        quantity: updated.quantity,
      });
    }
    await client.query(
      `INSERT INTO stock_movements
       (venue_id, menu_item_id, menu_item_name, order_id, actor_user_id, movement_type,
        quantity_change, quantity_after, status_after, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [venueId, menuItemId, targets.get(menuItemId)?.name || stock.name, orderId, actorUserId || null,
        reservationDelta > 0 ? 'deduction' : 'order_release', -reservationDelta,
        updated.quantity, status, note || null]
    );
  }

  return { error: null };
}

module.exports = { STOCK_STATUS_SQL, adjustOrderStock, getStockStatus, persistStockAlert };
