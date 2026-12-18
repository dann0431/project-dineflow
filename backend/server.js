require('dotenv').config();
const express = require('express');
const cors = require('cors');
const pool = require('./config/db');
const authRoutes = require('./routes/auth');
const orderRoutes = require('./routes/orders');
const menuRoutes = require('./routes/menu');
const kdsRoutes = require('./routes/kds');
const adminRoutes = require('./routes/admin');
const superAdminRoutes = require('./routes/superAdmin');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(express.json());

const configuredOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (
      configuredOrigins.includes(origin) ||
      /^https?:\/\/localhost(?::\d+)?$/i.test(origin) ||
      /^https:\/\/([a-z0-9-]+\.)*vercel\.app$/i.test(origin)
    ) {
      return callback(null, true);
    }
    return callback(new Error('Origin not allowed by CORS'));
  },
}));

const VENUE_VERIFICATION_STATUSES = ['pending', 'verified', 'rejected'];

function errorMessage(err) {
  if (typeof err?.message === 'string' && err.message.trim()) return err.message;
  if (err?.code) return `Database error (${err.code})`;
  return 'An unexpected database error occurred';
}

app.get('/', (req, res) => {
  res.status(200).json({
    ok: true,
    service: 'DineFlow Backend API',
    health: '/api/health',
  });
});

// Health & Neon connection check
app.get('/api/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW() AS server_time');
    return res.json({
      ok: true,
      database: 'neon',
      server_time: result.rows[0].server_time,
    });
  } catch (err) {
    const message = errorMessage(err);
    console.error('Health check failed:', { message, code: err?.code });
    return res.status(500).json({
      ok: false,
      error: message,
      hasDatabaseUrl: Boolean(process.env.DATABASE_URL),
    });
  }
});

// Venues (Super Admin & Restaurant Admin)
app.get('/api/venues', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM venues ORDER BY id ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

app.post('/api/venues', async (req, res) => {
  try {
    const {
      name,
      address = null,
      phone = null,
      tin_number = null,
      license_number = null,
      verification_status = 'pending',
    } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Venue name is required' });
    }
    if (!VENUE_VERIFICATION_STATUSES.includes(verification_status)) {
      return res.status(400).json({ error: 'Invalid venue verification status' });
    }

    const { rows } = await pool.query(
      `INSERT INTO venues (name, address, phone, tin_number, license_number, verification_status, verified_at)
       VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $6 = 'verified' THEN NOW() ELSE NULL END) RETURNING *`,
      [name.trim(), address, phone, tin_number, license_number, verification_status]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

const updateVenue = async (req, res) => {
  try {
    const fields = {
      name: 'name',
      address: 'address',
      phone: 'phone',
      tin_number: 'tin_number',
      license_number: 'license_number',
      verification_status: 'verification_status',
    };
    const updates = Object.entries(fields).filter(([field]) =>
      Object.prototype.hasOwnProperty.call(req.body, field)
    );
    if (!updates.length) {
      return res.status(400).json({ error: 'At least one venue field must be provided' });
    }
    if (
      Object.prototype.hasOwnProperty.call(req.body, 'name') &&
      (typeof req.body.name !== 'string' || !req.body.name.trim())
    ) {
      return res.status(400).json({ error: 'Venue name is required' });
    }
    if (
      Object.prototype.hasOwnProperty.call(req.body, 'verification_status') &&
      !VENUE_VERIFICATION_STATUSES.includes(req.body.verification_status)
    ) {
      return res.status(400).json({ error: 'Invalid venue verification status' });
    }

    const values = updates.map(([field]) =>
      field === 'name' ? req.body[field].trim() : req.body[field]
    );
    values.push(req.params.id);
    const assignments = updates.map(([field, column], index) => `${column} = $${index + 1}`);
    if (req.body.verification_status === 'verified') {
      assignments.push('verified_at = COALESCE(verified_at, NOW())');
    }
    const { rows } = await pool.query(
      `UPDATE venues SET ${assignments.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    );
    if (!rows.length) return res.status(404).json({ error: 'Venue not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
};

app.patch('/api/venues/:id', updateVenue);
app.put('/api/venues/:id', updateVenue);

// Menu items (Customer & Restaurant Admin)
app.get('/api/menu', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM menu_items ORDER BY id ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

app.post('/api/menu', async (req, res) => {
  try {
    const {
      venue_id = 1,
      name,
      name_am = null,
      category = 'Main',
      station = 'Hot kitchen',
      price_etb,
      prep_mins = 15,
      available = true,
    } = req.body;
    const rawImageUrl = req.body.image_url;
    if (rawImageUrl !== undefined && rawImageUrl !== null && typeof rawImageUrl !== 'string') {
      return res.status(400).json({ error: 'Menu item image_url must be a string or null' });
    }
    const image_url = typeof rawImageUrl === 'string' ? rawImageUrl.trim() || null : null;
    const { rows } = await pool.query(
      `INSERT INTO menu_items (venue_id, name, name_am, category, station, price_etb, prep_mins, available, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [venue_id, name, name_am, category, station, price_etb, prep_mins, available, image_url]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

const updateMenuItem = async (req, res) => {
  try {
    const fields = {
      venue_id: 'venue_id',
      name: 'name',
      name_am: 'name_am',
      category: 'category',
      station: 'station',
      price_etb: 'price_etb',
      prep_mins: 'prep_mins',
      available: 'available',
      image_url: 'image_url',
    };
    const updates = Object.entries(fields).filter(([field]) =>
      Object.prototype.hasOwnProperty.call(req.body, field)
    );
    if (!updates.length) {
      return res.status(400).json({ error: 'At least one menu field must be provided' });
    }
    if (
      Object.prototype.hasOwnProperty.call(req.body, 'image_url') &&
      req.body.image_url !== null &&
      typeof req.body.image_url !== 'string'
    ) {
      return res.status(400).json({ error: 'Menu item image_url must be a string or null' });
    }

    const values = updates.map(([field]) => {
      if (field !== 'image_url') return req.body[field];
      return typeof req.body.image_url === 'string' ? req.body.image_url.trim() || null : null;
    });
    values.push(req.params.id);
    const assignments = updates.map(([field, column], index) => `${column} = $${index + 1}`);
    const { rows } = await pool.query(
      `UPDATE menu_items SET ${assignments.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    );
    if (!rows.length) return res.status(404).json({ error: 'Menu item not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
};

app.patch('/api/menu/:id', updateMenuItem);
app.put('/api/menu/:id', updateMenuItem);

app.delete('/api/menu/:id', async (req, res) => {
  try {
    const { rows } = await pool.query('DELETE FROM menu_items WHERE id = $1 RETURNING id', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Menu item not found' });
    res.status(204).end();
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Orders (Customer creates -> Restaurant Admin verifies payment -> KDS updates kitchen status)
app.get('/api/orders', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM orders ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

app.post('/api/orders', async (req, res) => {
  try {
    const { venue_id = 1, table_number, items, total_etb } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO orders (venue_id, table_number, items, total_etb, payment_status, kitchen_status)
       VALUES ($1, $2, $3::jsonb, $4, 'pending', 'waiting_payment') RETURNING *`,
      [venue_id, table_number, JSON.stringify(items || []), total_etb]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

app.patch('/api/orders/:id/verify-payment', async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await pool.query(
      `UPDATE orders
       SET payment_status = 'verified',
           kitchen_status = CASE WHEN kitchen_status = 'waiting_payment' THEN 'queued' ELSE kitchen_status END
       WHERE id = $1 RETURNING *`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Order not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

app.patch('/api/orders/:id/kitchen-status', async (req, res) => {
  try {
    const { id } = req.params;
    const { kitchen_status } = req.body;
    const { rows } = await pool.query(
      `UPDATE orders SET kitchen_status = $1 WHERE id = $2 RETURNING *`,
      [kitchen_status, id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Order not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Shifts (Restaurant Admin & KDS)
app.get('/api/shifts', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM shifts ORDER BY id ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

app.post('/api/shifts', async (req, res) => {
  try {
    const {
      venue_id = 1,
      staff_name,
      role = null,
      start_time = null,
      end_time = null,
      status = 'active',
    } = req.body;
    if (!staff_name || typeof staff_name !== 'string' || !staff_name.trim()) {
      return res.status(400).json({ error: 'Staff name is required' });
    }

    const { rows } = await pool.query(
      `INSERT INTO shifts (venue_id, staff_name, role, start_time, end_time, status)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [venue_id, staff_name.trim(), role, start_time, end_time, status]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Feedback (Customer sends -> Restaurant Admin & Super Admin view)
app.get('/api/feedback', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM feedback ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

app.post('/api/feedback', async (req, res) => {
  try {
    const { venue_id = 1, customer_name, contact_info, message } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO feedback (venue_id, customer_name, contact_info, message)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [venue_id, customer_name, contact_info, message]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Modular API routers
app.use('/api/auth', authRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/kds', kdsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/superAdmin', superAdminRoutes);

app.use(notFound);
app.use(errorHandler);

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`DineFlow backend running on http://localhost:${PORT}`);
  });
}

module.exports = app;