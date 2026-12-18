const pool = require('../config/db');

exports.list = async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM menu_items ORDER BY id ASC');
    res.json(rows);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const b = req.body;
    const rawImage = b.image_url ?? b.imageUrl;
    if (rawImage !== undefined && rawImage !== null && typeof rawImage !== 'string') {
      return res.status(400).json({ error: 'Menu item image_url must be a string or null' });
    }
    const { rows } = await pool.query(
      `INSERT INTO menu_items (venue_id, name, name_am, category, station, price_etb, prep_mins, available, image_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [b.venue_id ?? b.venueId ?? 1, b.name ?? b.nameEn, b.name_am ?? b.nameAm ?? null,
       b.category ?? 'Main', b.station ?? 'Hot kitchen', b.price_etb ?? b.price,
       b.prep_mins ?? b.prepMins ?? 15, b.available ?? true,
       typeof rawImage === 'string' ? rawImage.trim() || null : null]
    );
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const map = {
      venue_id: 'venue_id', venueId: 'venue_id', name: 'name', nameEn: 'name',
      name_am: 'name_am', nameAm: 'name_am', category: 'category', station: 'station',
      price_etb: 'price_etb', price: 'price_etb', prep_mins: 'prep_mins',
      prepMins: 'prep_mins', available: 'available', image_url: 'image_url', imageUrl: 'image_url',
    };
    const updates = Object.entries(map).filter(([key]) =>
      Object.prototype.hasOwnProperty.call(req.body, key)
    );
    if (!updates.length) return res.status(400).json({ error: 'At least one menu field must be provided' });
    const values = [];
    const assignments = [];
    for (const [key, column] of updates) {
      let value = req.body[key];
      if (column === 'image_url') value = typeof value === 'string' ? value.trim() || null : null;
      values.push(value);
      assignments.push(`${column} = $${values.length}`);
    }
    values.push(req.params.id);
    const { rows } = await pool.query(
      `UPDATE menu_items SET ${assignments.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    );
    if (!rows.length) return res.status(404).json({ error: 'Menu item not found' });
    res.json(rows[0]);
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const { rows } = await pool.query('DELETE FROM menu_items WHERE id = $1 RETURNING id', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Menu item not found' });
    res.status(204).end();
  } catch (err) { next(err); }
};
