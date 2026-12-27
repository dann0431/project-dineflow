require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const pool = require('./config/db');
const ensureSchema = require('./config/ensureSchema');
const authRoutes = require('./routes/auth');
const orderRoutes = require('./routes/orders');
const menuRoutes = require('./routes/menu');
const kdsRoutes = require('./routes/kds');
const adminRoutes = require('./routes/admin');
const inventoryRoutes = require('./routes/inventory');
const adminController = require('./controllers/adminController');
const superAdminRoutes = require('./routes/superAdmin');
const { requireAuth, requireRole } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(express.json());
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  next();
});

const configuredOrigins = [
  'https://dineflow-customer.vercel.app',
  ...((process.env.CORS_ORIGINS || '').split(',')),
]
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
    const { rows } = await pool.query(
      `SELECT id, name, type, open, address, tax_rate, service_charge_rate, currency,
              sla_minutes, critical_sla_minutes, kds_requires_shift, created_at
       FROM venues ORDER BY id ASC`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

app.post('/api/venues', requireAuth, requireRole('SUPER_ADMIN'), async (req, res) => {
  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    const {
      name,
      type = 'restaurant',
      email,
      contact_email = null,
      owner_name = null,
      owner_email = null,
      owner_phone = null,
      address = null,
      phone = null,
      tin_number = null,
      license_number = null,
      verification_status = 'pending',
      admin_name,
      admin_email,
      admin_password,
    } = req.body || {};
    const normalizedEmail = String(email || admin_email || contact_email || owner_email || '').trim().toLowerCase();
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Venue name is required' });
    }
    if (!['restaurant', 'hotel'].includes(String(type).toLowerCase())) {
      return res.status(400).json({ error: 'Venue type must be restaurant or hotel' });
    }
    if (!VENUE_VERIFICATION_STATUSES.includes(verification_status)) {
      return res.status(400).json({ error: 'Invalid venue verification status' });
    }
    if (typeof admin_name !== 'string' || !admin_name.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
      typeof admin_password !== 'string' || admin_password.length < 8) {
      return res.status(400).json({ error: 'Admin name, a valid business email, and a password of at least 8 characters are required' });
    }
    await client.query('BEGIN');
    transactionStarted = true;
    const duplicate = await client.query('SELECT 1 FROM users WHERE lower(trim(email)) = $1 LIMIT 1', [normalizedEmail]);
    if (duplicate.rows.length) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(400).json({ error: 'An account already uses that admin email' });
    }
    const { rows } = await client.query(
      `INSERT INTO venues
       (name, type, address, phone, contact_email, owner_name, owner_email, owner_phone,
        tin_number, license_number, verification_status, verified_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
         CASE WHEN $11 = 'verified' THEN NOW() ELSE NULL END) RETURNING *`,
      [name.trim(), String(type).toLowerCase(), address, phone, normalizedEmail || contact_email, owner_name, normalizedEmail || owner_email, owner_phone,
        tin_number, license_number, verification_status]
    );
    const venue = rows[0];
    const restaurantResult = await client.query(
      'INSERT INTO restaurants (name, address, type) VALUES ($1, $2, $3) RETURNING id',
      [venue.name, venue.address, venue.type]
    );
    await client.query(
      'UPDATE venues SET legacy_restaurant_id = $1 WHERE id = $2',
      [restaurantResult.rows[0].id, venue.id]
    );
    await client.query(
      'UPDATE restaurants SET venue_id = $1 WHERE id = $2',
      [venue.id, restaurantResult.rows[0].id]
    );
    const passwordHash = await bcrypt.hash(admin_password, 12);
    await client.query(
      `INSERT INTO users (restaurant_id, venue_id, name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, $5, $6, 'RESTAURANT_ADMIN')`,
      [restaurantResult.rows[0].id, venue.id, admin_name.trim(), normalizedEmail, phone, passwordHash]
    );
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, 'venue.created', 'venue', $2, $3::jsonb)`,
      [req.user.userId, String(venue.id), JSON.stringify({
        name: venue.name,
        verification_status: venue.verification_status,
      })]
    );
    if (venue.verification_status === 'verified') {
      await client.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, 'venue.verified', 'venue', $2, $3::jsonb)`,
        [req.user.userId, String(venue.id), JSON.stringify({ source: 'venue_creation' })]
      );
    }
    await client.query('COMMIT');
    transactionStarted = false;
    return res.status(201).json(venue);
  } catch (err) {
    if (client && transactionStarted) await client.query('ROLLBACK');
    return res.status(500).json({ error: errorMessage(err) });
  } finally {
    if (client) client.release();
  }
});

const updateVenue = async (req, res) => {
  try {
    const body = req.body || {};
    const venueId = Number(req.params.id);
    if (!Number.isInteger(venueId) || venueId < 1) return res.status(400).json({ error: 'A valid venue id is required' });
    if (req.user.role === 'RESTAURANT_ADMIN' && Number(req.user.venueId) !== venueId) {
      return res.status(403).json({ error: 'Venue access denied' });
    }
    const verificationFields = ['tin_number', 'license_number', 'verification_status'];
    if (req.user.role !== 'SUPER_ADMIN' &&
      verificationFields.some((field) => Object.prototype.hasOwnProperty.call(body, field))) {
      return res.status(403).json({ error: 'Only a Super Admin can change venue verification details' });
    }
    const fields = {
      name: 'name',
      type: 'type',
      open: 'open',
      address: 'address',
      phone: 'phone',
      contact_email: 'contact_email',
      owner_name: 'owner_name',
      owner_email: 'owner_email',
      owner_phone: 'owner_phone',
      tax_rate: 'tax_rate',
      service_charge_rate: 'service_charge_rate',
      currency: 'currency',
      sla_minutes: 'sla_minutes',
      critical_sla_minutes: 'critical_sla_minutes',
      kds_requires_shift: 'kds_requires_shift',
      tin_number: 'tin_number',
      license_number: 'license_number',
      verification_status: 'verification_status',
    };
    const updates = Object.entries(fields).filter(([field]) =>
      Object.prototype.hasOwnProperty.call(body, field)
    );
    if (!updates.length) {
      return res.status(400).json({ error: 'At least one venue field must be provided' });
    }
    if (
      Object.prototype.hasOwnProperty.call(body, 'name') &&
      (typeof body.name !== 'string' || !body.name.trim())
    ) {
      return res.status(400).json({ error: 'Venue name is required' });
    }
    if (
      Object.prototype.hasOwnProperty.call(body, 'verification_status') &&
      !VENUE_VERIFICATION_STATUSES.includes(body.verification_status)
    ) {
      return res.status(400).json({ error: 'Invalid venue verification status' });
    }
    if (
      Object.prototype.hasOwnProperty.call(body, 'type') &&
      !['restaurant', 'hotel'].includes(String(body.type).toLowerCase())
    ) return res.status(400).json({ error: 'Venue type must be restaurant or hotel' });
    if (Object.prototype.hasOwnProperty.call(body, 'open') && typeof body.open !== 'boolean') {
      return res.status(400).json({ error: 'open must be a boolean' });
    }
    if (Object.prototype.hasOwnProperty.call(body, 'currency') &&
      (typeof body.currency !== 'string' || !/^[A-Z]{3}$/.test(body.currency))) {
      return res.status(400).json({ error: 'currency must be a three-letter uppercase code' });
    }
    for (const field of ['tax_rate', 'service_charge_rate']) {
      if (Object.prototype.hasOwnProperty.call(body, field) &&
        (!Number.isFinite(Number(body[field])) || Number(body[field]) < 0 || Number(body[field]) > 100)) {
        return res.status(400).json({ error: `${field} must be a number from 0 to 100` });
      }
    }
    for (const field of ['sla_minutes', 'critical_sla_minutes']) {
      if (Object.prototype.hasOwnProperty.call(body, field) &&
        (!Number.isInteger(Number(body[field])) || Number(body[field]) < 1 || Number(body[field]) > 360)) {
        return res.status(400).json({ error: `${field} must be an integer from 1 to 360` });
      }
    }
    if (Object.prototype.hasOwnProperty.call(body, 'kds_requires_shift') &&
      typeof body.kds_requires_shift !== 'boolean') {
      return res.status(400).json({ error: 'kds_requires_shift must be a boolean' });
    }

    const values = updates.map(([field]) =>
      field === 'name' ? body[field].trim()
        : field === 'type' ? String(body[field]).toLowerCase() : body[field]
    );
    values.push(venueId);
    const assignments = updates.map(([field, column], index) => `${column} = $${index + 1}`);
    if (Object.prototype.hasOwnProperty.call(body, 'verification_status')) {
      assignments.push(body.verification_status === 'verified'
        ? 'verified_at = COALESCE(verified_at, NOW())'
        : 'verified_at = NULL');
    }
    const client = await pool.connect();
    let transactionStarted = false;
    try {
      await client.query('BEGIN');
      transactionStarted = true;
      const { rows: currentRows } = await client.query(
        'SELECT verification_status FROM venues WHERE id = $1 FOR UPDATE',
        [venueId]
      );
      if (!currentRows.length) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return res.status(404).json({ error: 'Venue not found' });
      }
      const { rows } = await client.query(
        `UPDATE venues SET ${assignments.join(', ')} WHERE id = $${values.length} RETURNING *`,
        values
      );
      const verificationChanged = Object.prototype.hasOwnProperty.call(body, 'verification_status') &&
        body.verification_status !== currentRows[0].verification_status;
      const action = verificationChanged && body.verification_status === 'verified'
        ? 'venue.verified'
        : verificationChanged && body.verification_status === 'rejected'
          ? 'venue.rejected'
          : 'venue.updated';
      await client.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'venue', $3, $4::jsonb)`,
        [req.user.userId, action, String(venueId), JSON.stringify({
          fields: updates.map(([field]) => field),
          ...(verificationChanged ? { verification_status: body.verification_status } : {}),
        })]
      );
      await client.query('COMMIT');
      transactionStarted = false;
      return res.json(rows[0]);
    } catch (err) {
      if (transactionStarted) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackError) {
          console.error('Venue update rollback failed:', rollbackError);
        }
      }
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
};

app.patch('/api/venues/:id', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), updateVenue);
app.put('/api/venues/:id', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), updateVenue);
app.delete('/api/venues/:id', requireAuth, requireRole('SUPER_ADMIN'), async (req, res) => {
  const venueId = Number(req.params.id);
  if (!Number.isInteger(venueId) || venueId < 1) return res.status(400).json({ error: 'A valid venue id is required' });
  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const { rows: venueRows } = await client.query(
      'SELECT legacy_restaurant_id FROM venues WHERE id = $1 FOR UPDATE',
      [venueId]
    );
    if (!venueRows.length) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ error: 'Venue not found' });
    }
    const restaurantId = venueRows[0].legacy_restaurant_id;
    await client.query(
      `UPDATE users SET active = FALSE, venue_id = NULL, restaurant_id = NULL
       WHERE venue_id = $1 OR ($2::bigint IS NOT NULL AND restaurant_id = $2)`,
      [venueId, restaurantId]
    );
    await client.query('DELETE FROM venues WHERE id = $1', [venueId]);
    if (restaurantId) await client.query('DELETE FROM restaurants WHERE id = $1', [restaurantId]);
    await client.query('COMMIT');
    transactionStarted = false;
    return res.status(204).end();
  } catch (err) {
    if (client && transactionStarted) {
      try { await client.query('ROLLBACK'); } catch (rollbackError) {
        console.error('Venue deletion rollback failed:', rollbackError);
      }
    }
    return res.status(500).json({ error: errorMessage(err) });
  } finally {
    if (client) client.release();
  }
});

app.get('/api/tables', requireAuth, requireRole('CUSTOMER', 'RESTAURANT_ADMIN', 'KITCHEN_STAFF', 'SUPER_ADMIN'), async (req, res) => {
  const venueId = Number(req.query.venue_id);
  if (!Number.isInteger(venueId) || venueId < 1) return res.status(400).json({ error: 'A valid venue_id is required' });
  if (['RESTAURANT_ADMIN', 'KITCHEN_STAFF'].includes(req.user.role) && Number(req.user.venueId) !== venueId) {
    return res.status(403).json({ error: 'Venue access denied' });
  }
  try {
    const { rows } = await pool.query(
      `SELECT t.*,
        EXISTS (
          SELECT 1 FROM orders o
          WHERE o.venue_id = t.venue_id
            AND o.table_number = t.name
            AND o.kitchen_status NOT IN ('completed', 'cancelled')
        ) AS occupied
       FROM venue_tables t WHERE t.venue_id = $1 AND t.active = TRUE ORDER BY t.id ASC`,
      [venueId]
    );
    return res.status(200).json(rows);
  } catch (err) { return res.status(500).json({ error: errorMessage(err) }); }
});

app.post('/api/tables', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { venue_id: venueId, name, zone = null, type = 'table' } = req.body || {};
  if (!Number.isInteger(Number(venueId)) || Number(venueId) < 1 || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'A valid venue_id and table name are required' });
  }
  if (!['table', 'room'].includes(type)) return res.status(400).json({ error: 'type must be table or room' });
  if (req.user.role === 'RESTAURANT_ADMIN' && Number(req.user.venueId) !== Number(venueId)) {
    return res.status(403).json({ error: 'Venue access denied' });
  }
  try {
    const { rows } = await pool.query(
      'INSERT INTO venue_tables (venue_id, name, zone, type) VALUES ($1, $2, $3, $4) RETURNING *',
      [Number(venueId), name.trim(), zone, type]
    );
    return res.status(201).json(rows[0]);
  } catch (err) { return res.status(err.code === '23505' ? 400 : 500).json({ error: err.code === '23505' ? 'That table or room already exists for this venue' : errorMessage(err) }); }
});

app.use('/api/orders', orderRoutes);
app.patch('/api/orders/:id/verify-payment', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), adminController.verifyPayment);

// Shifts (Restaurant Admin & KDS)
app.get('/api/shifts', requireAuth, requireRole('RESTAURANT_ADMIN', 'KITCHEN_STAFF', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const requestedVenueId = req.query.venue_id ? Number(req.query.venue_id) : null;
    if (requestedVenueId !== null && (!Number.isInteger(requestedVenueId) || requestedVenueId < 1)) {
      return res.status(400).json({ error: 'venue_id must be a positive integer' });
    }
    const venueId = req.user.role === 'SUPER_ADMIN' ? requestedVenueId : Number(req.user.venueId);
    if (req.user.role !== 'SUPER_ADMIN' && requestedVenueId !== null && requestedVenueId !== venueId) {
      return res.status(403).json({ error: 'Venue access denied' });
    }
    if (venueId !== null && (!Number.isInteger(venueId) || venueId < 1)) {
      return res.status(400).json({ error: 'venue_id must be a positive integer' });
    }
    let rows;
    if (req.user.role === 'KITCHEN_STAFF') {
      const result = await pool.query(
        `SELECT s.* FROM shifts s
         JOIN users u ON u.id = $1
         WHERE s.venue_id = $2 AND s.status = 'active'
           AND lower(trim(s.staff_name)) = lower(trim(u.name))
         ORDER BY s.start_time ASC`,
        [Number(req.user.userId), venueId]
      );
      rows = result.rows;
    } else {
      const result = await pool.query(
        `SELECT * FROM shifts WHERE ($1::bigint IS NULL OR venue_id = $1) ORDER BY id ASC`,
        [venueId]
      );
      rows = result.rows;
    }
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

app.post('/api/shifts', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const {
      venue_id: venueId,
      staff_name,
      role = null,
      station = null,
      start_time = null,
      end_time = null,
      status = 'active',
    } = req.body || {};
    if (!Number.isInteger(Number(venueId)) || Number(venueId) < 1) {
      return res.status(400).json({ error: 'A valid venue_id is required' });
    }
    if (req.user.role === 'RESTAURANT_ADMIN' && Number(req.user.venueId) !== Number(venueId)) {
      return res.status(403).json({ error: 'Venue access denied' });
    }
    if (!staff_name || typeof staff_name !== 'string' || !staff_name.trim()) {
      return res.status(400).json({ error: 'Staff name is required' });
    }
    if (!['active', 'inactive'].includes(status)) {
      return res.status(400).json({ error: 'status must be active or inactive' });
    }

    const { rows } = await pool.query(
      `INSERT INTO shifts (venue_id, staff_name, role, station, start_time, end_time, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [venueId, staff_name.trim(), role, station, start_time, end_time, status]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

app.patch('/api/shifts/:id', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const shiftId = Number(req.params.id);
  if (!Number.isInteger(shiftId) || shiftId < 1) return res.status(400).json({ error: 'A valid shift id is required' });
  const allowedFields = ['staff_name', 'role', 'station', 'start_time', 'end_time', 'status'];
  const updates = allowedFields.filter((field) => Object.prototype.hasOwnProperty.call(req.body || {}, field));
  if (!updates.length) return res.status(400).json({ error: 'At least one shift field must be provided' });
  if (req.body.staff_name !== undefined &&
    (typeof req.body.staff_name !== 'string' || !req.body.staff_name.trim())) {
    return res.status(400).json({ error: 'Staff name is required' });
  }
  if (req.body.status !== undefined && !['active', 'inactive'].includes(req.body.status)) {
    return res.status(400).json({ error: 'status must be active or inactive' });
  }
  try {
    const values = updates.map((field) => field === 'staff_name' ? req.body[field].trim() : req.body[field]);
    values.push(shiftId);
    const scope = req.user.role === 'RESTAURANT_ADMIN'
      ? ` AND venue_id = $${values.push(Number(req.user.venueId))}` : '';
    const { rows } = await pool.query(
      `UPDATE shifts SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')}
       WHERE id = $${updates.length + 1}${scope} RETURNING *`,
      values
    );
    if (!rows.length) return res.status(404).json({ error: 'Shift not found' });
    return res.status(200).json(rows[0]);
  } catch (err) {
    return res.status(500).json({ error: errorMessage(err) });
  }
});

// Feedback (Customer sends -> Restaurant Admin & Super Admin view)
app.get('/api/feedback', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const requestedVenueId = req.query.venue_id ? Number(req.query.venue_id) : null;
    if (requestedVenueId !== null && (!Number.isInteger(requestedVenueId) || requestedVenueId < 1)) {
      return res.status(400).json({ error: 'venue_id must be a positive integer' });
    }
    if (req.user.role === 'RESTAURANT_ADMIN' && requestedVenueId !== null &&
      Number(req.user.venueId) !== requestedVenueId) return res.status(403).json({ error: 'Venue access denied' });
    const venueId = req.user.role === 'SUPER_ADMIN' ? requestedVenueId : Number(req.user.venueId);
    if (req.user.role === 'RESTAURANT_ADMIN' && (!Number.isInteger(venueId) || venueId < 1)) {
      return res.status(403).json({ error: 'No venue is assigned to this account' });
    }
    const { rows } = await pool.query(
      'SELECT * FROM feedback WHERE ($1::bigint IS NULL OR venue_id = $1) ORDER BY id DESC',
      [venueId]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

app.post('/api/feedback', requireAuth, requireRole('CUSTOMER'), async (req, res) => {
  try {
    const { venue_id: venueId, customer_name, contact_info, message } = req.body || {};
    if (!Number.isInteger(Number(venueId)) || Number(venueId) < 1) {
      return res.status(400).json({ error: 'A valid venue_id is required' });
    }
    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Feedback message is required' });
    }
    const { rows } = await pool.query(
      `INSERT INTO feedback (venue_id, customer_id, customer_name, contact_info, message)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [venueId, req.user.userId, customer_name, contact_info, message.trim()]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Modular API routers
app.use('/api/auth', authRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/kds', kdsRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/superAdmin', superAdminRoutes);

app.use(notFound);
app.use(errorHandler);

if (require.main === module) {
  ensureSchema()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`DineFlow backend running on http://localhost:${PORT}`);
      });
    })
    .catch(async (error) => {
      console.error('Startup database schema initialization failed; server will not start:', error);
      try {
        await pool.end();
      } catch (closeError) {
        console.error('Could not close the database pool after startup failure:', closeError);
      }
      process.exitCode = 1;
  });
}

module.exports = app;