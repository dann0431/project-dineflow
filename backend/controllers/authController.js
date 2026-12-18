const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { signToken } = require('../middleware/auth');

function phoneLookupValues(phone) {
  const digits = phone.replace(/\D/g, '');
  const values = new Set([digits]);
  if (digits.startsWith('251') && digits.length > 3) values.add(`0${digits.slice(3)}`);
  if (digits.startsWith('0') && digits.length > 1) values.add(`251${digits.slice(1)}`);
  if (digits.startsWith('9') && digits.length === 9) {
    values.add(`0${digits}`);
    values.add(`251${digits}`);
  }
  return [...values].filter(Boolean);
}

async function loginUser(req, res, allowedRoles) {
  const identifier = String(req.body?.email || req.body?.phone || req.body?.identifier || '').trim();
  const password = req.body?.password;
  if (!identifier || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email or phone and password are required' });
  }
  if (password.trim().length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters long' });
  }

  const isEmail = identifier.includes('@');
  const lookupValues = isEmail ? [identifier.toLowerCase()] : phoneLookupValues(identifier);
  if (!lookupValues.length) {
    return res.status(400).json({ error: 'Enter a valid email address or phone number' });
  }
  const lookup = isEmail
    ? 'lower(email) = $1'
    : `regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g') = ANY($1::text[])`;
  const { rows } = await pool.query(
    `SELECT * FROM users WHERE ${lookup} AND role = ANY($2) LIMIT 2`,
    [isEmail ? lookupValues[0] : lookupValues, allowedRoles]
  );
  if (rows.length > 1) {
    return res.status(409).json({ error: 'Multiple accounts use this phone number. Sign in with email instead.' });
  }
  const user = rows[0];
  if (!user || !user.password_hash || !await bcrypt.compare(password, user.password_hash) || !user.active) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = signToken(user);
  return res.json({ accessToken: token, token, user: publicUser(user) });
}

function publicUser(user) {
  return {
    id: String(user.id),
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    restaurantId: user.restaurant_id,
    venueId: user.venue_id,
  };
}

exports.register = async (req, res, next) => {
  try {
    const { name, email, phone, password } = req.body || {};
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    if (password.trim().length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters long' });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await pool.query(
      'SELECT id FROM users WHERE lower(email) = $1 LIMIT 1',
      [normalizedEmail]
    );
    if (existing.rows.length) return res.status(409).json({ error: 'Email is already registered' });
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, 'CUSTOMER')
       RETURNING *`,
      [name || null, normalizedEmail, phone || null, passwordHash]
    );
    const token = signToken(rows[0]);
    res.status(201).json({ accessToken: token, token, user: publicUser(rows[0]) });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Email is already registered' });
    next(err);
  }
};

exports.customerLogin = (req, res, next) => loginUser(req, res, ['CUSTOMER']).catch(next);
exports.adminLogin = (req, res, next) => loginUser(req, res, ['RESTAURANT_ADMIN']).catch(next);
exports.superAdminLogin = (req, res, next) => loginUser(req, res, ['SUPER_ADMIN']).catch(next);

exports.kdsLogin = async (req, res, next) => {
  try {
    const { pin, email, password } = req.body;
    let user;
    if (pin) {
      const { rows } = await pool.query(
        `SELECT * FROM users WHERE role = 'KITCHEN_STAFF' AND active = TRUE`
      );
      user = rows.find((row) => row.pin_hash && bcrypt.compareSync(String(pin), row.pin_hash));
    } else if (email && password) {
      if (typeof password !== 'string' || password.trim().length < 4) {
        return res.status(400).json({ error: 'Password must be at least 4 characters long' });
      }
      const { rows } = await pool.query(
        `SELECT * FROM users WHERE lower(email) = $1 AND role = 'KITCHEN_STAFF' LIMIT 1`,
        [String(email).trim().toLowerCase()]
      );
      if (rows[0]?.password_hash && await bcrypt.compare(password, rows[0].password_hash)) user = rows[0];
    }
    if (!user) return res.status(401).json({ error: 'Invalid KDS credentials' });
    const token = signToken(user);
    res.json({ accessToken: token, token, user: publicUser(user) });
  } catch (err) { next(err); }
};

exports.me = async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE id = $1 LIMIT 1', [req.user.userId]);
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    res.json(publicUser(rows[0]));
  } catch (err) { next(err); }
};
