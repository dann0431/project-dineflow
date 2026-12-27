const pool = require('../config/db');
const { STOCK_STATUS_SQL } = require('../services/inventoryService');

exports.list = async (req, res, next) => {
  try {
    const venueId = req.query.venue_id ? Number(req.query.venue_id) : null;
    if (venueId !== null && (!Number.isInteger(venueId) || venueId < 1)) {
      return res.status(400).json({ error: 'venue_id must be a positive integer' });
    }
    const { rows } = await pool.query(
      `SELECT menu.id, menu.restaurant_id, menu.venue_id, menu.name, menu.name_am,
              menu.category, menu.station, menu.price_etb, menu.prep_mins,
              menu.available AS menu_available,
              (menu.available AND (
                stock.menu_item_id IS NULL OR
                (stock.status_override IS DISTINCT FROM 'out' AND
                 (stock.quantity IS NULL OR stock.quantity > 0))
              )) AS available,
              menu.image_url, menu.created_at,
              stock.quantity AS stock_quantity, stock.low_threshold,
              ${STOCK_STATUS_SQL} AS stock_status
       FROM menu_items menu
       LEFT JOIN menu_item_stock stock
         ON stock.menu_item_id = menu.id AND stock.venue_id = menu.venue_id
       WHERE ($1::bigint IS NULL OR menu.venue_id = $1)
       ORDER BY menu.id ASC`,
      [venueId]
    );
    res.json(rows);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const b = req.body || {};
    const name = b.name ?? b.nameEn;
    const price = Number(b.price_etb ?? b.price);
    const prepMins = Number(b.prep_mins ?? b.prepMins ?? 15);
    const venueId = Number(b.venue_id ?? b.venueId);
    if (typeof name !== 'string' || !name.trim()) return res.status(400).json({ error: 'Menu item name is required' });
    if (!Number.isInteger(venueId) || venueId < 1) return res.status(400).json({ error: 'A valid venue_id is required' });
    if (req.user.role === 'RESTAURANT_ADMIN' && Number(req.user.venueId) !== venueId) {
      return res.status(403).json({ error: 'Venue access denied' });
    }
    if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: 'A valid non-negative price_etb is required' });
    if (!Number.isInteger(prepMins) || prepMins < 1) return res.status(400).json({ error: 'prep_mins must be a positive integer' });
    if (b.available !== undefined && typeof b.available !== 'boolean') {
      return res.status(400).json({ error: 'available must be a boolean' });
    }
    const rawImage = b.image_url ?? b.imageUrl;
    if (rawImage !== undefined && rawImage !== null && typeof rawImage !== 'string') {
      return res.status(400).json({ error: 'Menu item image_url must be a string or null' });
    }
    const client = await pool.connect();
    let transactionStarted = false;
    try {
      await client.query('BEGIN');
      transactionStarted = true;
      const { rows } = await client.query(
        `INSERT INTO menu_items (venue_id, name, name_am, category, station, price_etb, prep_mins, available, image_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [venueId, name.trim(), b.name_am ?? b.nameAm ?? null,
         b.category ?? 'Main', b.station ?? 'Hot kitchen', price,
         prepMins, b.available ?? true,
         typeof rawImage === 'string' ? rawImage.trim() || null : null]
      );
      await client.query(
        'INSERT INTO menu_item_stock (menu_item_id, venue_id, quantity) VALUES ($1, $2, 20)',
        [rows[0].id, venueId]
      );
      await client.query('COMMIT');
      transactionStarted = false;
      return res.status(201).json(rows[0]);
    } catch (err) {
      if (transactionStarted) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackError) {
          return next(rollbackError);
        }
      }
      return next(err);
    } finally {
      client.release();
    }
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const body = req.body || {};
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'A valid menu item id is required' });
    const map = {
      venue_id: 'venue_id', venueId: 'venue_id', name: 'name', nameEn: 'name',
      name_am: 'name_am', nameAm: 'name_am', category: 'category', station: 'station',
      price_etb: 'price_etb', price: 'price_etb', prep_mins: 'prep_mins',
      prepMins: 'prep_mins', available: 'available', image_url: 'image_url', imageUrl: 'image_url',
    };
    const updates = Object.entries(map).filter(([key]) =>
      Object.prototype.hasOwnProperty.call(body, key)
    );
    if (!updates.length) return res.status(400).json({ error: 'At least one menu field must be provided' });
    const requestedVenueId = body.venue_id ?? body.venueId;
    if (req.user.role === 'RESTAURANT_ADMIN' && requestedVenueId !== undefined &&
      Number(requestedVenueId) !== Number(req.user.venueId)) {
      return res.status(403).json({ error: 'Venue access denied' });
    }
    const values = [];
    const assignments = [];
    for (const [key, column] of updates) {
      let value = body[key];
      if (column === 'image_url') {
        if (value !== null && typeof value !== 'string') return res.status(400).json({ error: 'image_url must be a string or null' });
        value = typeof value === 'string' ? value.trim() || null : null;
      }
      if (column === 'name' && (typeof value !== 'string' || !value.trim())) {
        return res.status(400).json({ error: 'Menu item name is required' });
      }
      if (column === 'price_etb' && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
        return res.status(400).json({ error: 'price_etb must be a non-negative number' });
      }
      if (column === 'prep_mins' && (!Number.isInteger(Number(value)) || Number(value) < 1)) {
        return res.status(400).json({ error: 'prep_mins must be a positive integer' });
      }
      if (column === 'venue_id' && (!Number.isInteger(Number(value)) || Number(value) < 1)) {
        return res.status(400).json({ error: 'venue_id must be a positive integer' });
      }
      if (column === 'available' && typeof value !== 'boolean') {
        return res.status(400).json({ error: 'available must be a boolean' });
      }
      if (column === 'name') value = value.trim();
      if (column === 'price_etb' || column === 'prep_mins' || column === 'venue_id') value = Number(value);
      values.push(value);
      assignments.push(`${column} = $${values.length}`);
    }
    values.push(id);
    const scope = req.user.role === 'RESTAURANT_ADMIN' ? ` AND venue_id = $${values.push(Number(req.user.venueId))}` : '';
    const { rows } = await pool.query(
      `UPDATE menu_items SET ${assignments.join(', ')} WHERE id = $${updates.length + 1}${scope} RETURNING *`,
      values
    );
    if (!rows.length) return res.status(404).json({ error: 'Menu item not found' });
    res.json(rows[0]);
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'A valid menu item id is required' });
    const values = [id];
    const scope = req.user.role === 'RESTAURANT_ADMIN' ? ` AND venue_id = $${values.push(Number(req.user.venueId))}` : '';
    const { rows } = await pool.query(`DELETE FROM menu_items WHERE id = $1${scope} RETURNING id`, values);
    if (!rows.length) return res.status(404).json({ error: 'Menu item not found' });
    res.status(204).end();
  } catch (err) { next(err); }
};
