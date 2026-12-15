require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

function errorMessage(err) {
  if (typeof err?.message === 'string' && err.message.trim()) return err.message;
  if (err?.code) return `Database error (${err.code})`;
  return 'An unexpected database error occurred';
}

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
    const { name, address = null, phone = null } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Venue name is required' });
    }

    const { rows } = await pool.query(
      'INSERT INTO venues (name, address, phone) VALUES ($1, $2, $3) RETURNING *',
      [name.trim(), address, phone]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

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
    const { rows } = await pool.query(
      `INSERT INTO menu_items (venue_id, name, name_am, category, station, price_etb, prep_mins, available)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [venue_id, name, name_am, category, station, price_etb, prep_mins, available]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

app.patch('/api/menu/:id', async (req, res) => {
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
    };
    const updates = Object.entries(fields).filter(([field]) =>
      Object.prototype.hasOwnProperty.call(req.body, field)
    );
    if (!updates.length) {
      return res.status(400).json({ error: 'At least one menu field must be provided' });
    }

    const values = updates.map(([field]) => req.body[field]);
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
});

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

app.listen(PORT, () => {
  console.log(`DineFlow backend running on http://localhost:${PORT}`);
});