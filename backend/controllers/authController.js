const bcrypt = require('bcryptjs');
const { createHash, randomInt, timingSafeEqual } = require('crypto');
const pool = require('../config/db');
const { signToken } = require('../middleware/auth');
const BCRYPT_HASH_PATTERN = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

async function sendPasswordResetEmail(email, code) {
  const from = process.env.RESET_PASSWORD_FROM_EMAIL?.trim() || 'onboarding@resend.dev';
  console.log('Password reset email diagnostic: RESEND_API_KEY loaded:', Boolean(process.env.RESEND_API_KEY));
  console.log('Password reset email diagnostic: from:', from);
  if (!process.env.RESEND_API_KEY) throw new Error('Email delivery is not configured.');

  let response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: 'Your DineFlow password reset code',
        text: `Your DineFlow password reset code is ${code}. It expires in 15 minutes.`,
      }),
    });
  } catch (error) {
    console.error('Resend API request failed:', error);
    throw new Error('Email delivery failed.');
  }
  let providerResponse;
  try {
    providerResponse = await response.text();
  } catch (error) {
    console.error('Could not read the Resend API response:', error);
    throw new Error('Email delivery failed.');
  }
  console.log('Resend API response:', response.status, providerResponse);
  if (!response.ok) {
    console.error('Resend API returned an error:', response.status, providerResponse);
    throw new Error('Email delivery failed.');
  }
}

function hashResetCode(code) {
  return createHash('sha256').update(code).digest('hex');
}

const ADMIN_RESET_GENERIC_MESSAGE = 'If an eligible account exists, a verification code has been sent.';
const ADMIN_RESET_IP_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_RESET_IP_LIMIT = 30;
const adminResetIpRequests = new Map();

function isAdminResetIpRateLimited(req) {
  const now = Date.now();
  if (adminResetIpRequests.size > 2000) {
    for (const [key, entry] of adminResetIpRequests) {
      if (entry.expiresAt <= now) adminResetIpRequests.delete(key);
    }
  }
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const bucket = adminResetIpRequests.get(ip);
  if (!bucket || bucket.expiresAt <= now) {
    if (adminResetIpRequests.size >= 5000) {
      adminResetIpRequests.delete(adminResetIpRequests.keys().next().value);
    }
    adminResetIpRequests.set(ip, { count: 1, expiresAt: now + ADMIN_RESET_IP_WINDOW_MS });
    return false;
  }
  if (bucket.count >= ADMIN_RESET_IP_LIMIT) return true;
  bucket.count += 1;
  return false;
}

async function withPasswordResetTransaction(work) {
  const client = await pool.connect();
  let transactionStarted = false;
  try {
    await client.query('BEGIN');
    transactionStarted = true;
    const result = await work(client);
    await client.query('COMMIT');
    transactionStarted = false;
    return result;
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Password reset rollback failed:', rollbackError.message);
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

function resetCodeMatches(storedHash, code) {
  if (typeof storedHash !== 'string' || !/^[a-f0-9]{64}$/.test(storedHash)) return false;
  return timingSafeEqual(Buffer.from(storedHash, 'hex'), Buffer.from(hashResetCode(code), 'hex'));
}

async function findActiveRestaurantAdmin(client, email) {
  const { rows } = await client.query(
    `SELECT id FROM users
     WHERE lower(trim(email)) = $1 AND role = 'RESTAURANT_ADMIN' AND active = TRUE
     LIMIT 2 FOR UPDATE`,
    [email]
  );
  return rows.length === 1 ? rows[0] : null;
}

async function issueRestaurantAdminResetCode(req, res) {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (isAdminResetIpRateLimited(req) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.json({ message: ADMIN_RESET_GENERIC_MESSAGE });
  }
  const emailConfigured = Boolean(process.env.RESEND_API_KEY);
  try {
    const issued = await withPasswordResetTransaction(async (client) => {
      const user = await findActiveRestaurantAdmin(client, email);
      if (!user) return null;
      const { rows: countRows } = await client.query(
        `SELECT COUNT(*)::int AS request_count
         FROM password_reset_tokens
         WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 hour'`,
        [user.id]
      );
      if (countRows[0].request_count >= 3) return null;
      if (!emailConfigured && process.env.NODE_ENV === 'production') {
        return { deliveryUnavailable: true };
      }

      const code = String(randomInt(0, 1000000)).padStart(6, '0');
      await client.query(
        `UPDATE password_reset_tokens SET used_at = NOW()
         WHERE user_id = $1 AND used_at IS NULL`,
        [user.id]
      );
      const { rows } = await client.query(
        `INSERT INTO password_reset_tokens (user_id, code_hash, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '15 minutes')
         RETURNING id`,
        [user.id, hashResetCode(code)]
      );
      return { userId: user.id, tokenId: rows[0].id, email, code };
    });

    if (issued?.deliveryUnavailable) {
      console.error('Restaurant Admin password reset email delivery is not configured.');
    } else if (issued) {
      if (emailConfigured) {
        try {
          await sendPasswordResetEmail(issued.email, issued.code);
        } catch (error) {
          console.error('Restaurant Admin password reset email delivery failed:', error.message);
          if (process.env.NODE_ENV === 'production') {
            try {
              await pool.query(
                'UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1 AND used_at IS NULL',
                [issued.tokenId]
              );
            } catch (invalidateError) {
              console.error('Could not invalidate undelivered password reset code:', invalidateError.message);
            }
          } else {
            console.info('Restaurant Admin password reset code (non-production):', issued.code);
          }
        }
      } else {
        console.info('Restaurant Admin password reset code (non-production):', issued.code);
      }
    }
    return res.json({ message: ADMIN_RESET_GENERIC_MESSAGE });
  } catch (error) {
    console.error('Restaurant Admin password reset request failed:', error.message);
    return res.json({ message: ADMIN_RESET_GENERIC_MESSAGE });
  }
}

async function verifyRestaurantAdminResetCode(req, res, next) {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Invalid or expired verification code' });
    }

    const verified = await withPasswordResetTransaction(async (client) => {
      const user = await findActiveRestaurantAdmin(client, email);
      if (!user) return false;
      const { rows } = await client.query(
        `SELECT id, code_hash, expires_at, attempts
         FROM password_reset_tokens
         WHERE user_id = $1 AND used_at IS NULL
         ORDER BY id DESC LIMIT 1 FOR UPDATE`,
        [user.id]
      );
      const token = rows[0];
      if (!token || new Date(token.expires_at) <= new Date() || token.attempts >= 5) return false;
      if (!resetCodeMatches(token.code_hash, code)) {
        await client.query(
          `UPDATE password_reset_tokens
           SET attempts = attempts + 1,
               used_at = CASE WHEN attempts + 1 >= 5 THEN NOW() ELSE used_at END
           WHERE id = $1 AND used_at IS NULL AND attempts < 5`,
          [token.id]
        );
        return false;
      }
      await client.query(
        `UPDATE password_reset_tokens
         SET verified_at = COALESCE(verified_at, NOW())
         WHERE id = $1 AND used_at IS NULL`,
        [token.id]
      );
      return true;
    });
    if (!verified) return res.status(400).json({ error: 'Invalid or expired verification code' });
    return res.json({ message: 'Verification code verified' });
  } catch (error) {
    return next(error);
  }
}

async function resetRestaurantAdminPassword(req, res, next) {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const password = req.body?.password;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Invalid or expired verification code' });
    }
    if (typeof password !== 'string' || password.trim().length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long' });
    }

    const reset = await withPasswordResetTransaction(async (client) => {
      const user = await findActiveRestaurantAdmin(client, email);
      if (!user) return false;
      const { rows } = await client.query(
        `SELECT id, code_hash, expires_at, attempts
         FROM password_reset_tokens
         WHERE user_id = $1 AND used_at IS NULL AND verified_at IS NOT NULL
         ORDER BY id DESC LIMIT 1 FOR UPDATE`,
        [user.id]
      );
      const token = rows[0];
      if (!token || new Date(token.expires_at) <= new Date() || token.attempts >= 5) return false;
      if (!resetCodeMatches(token.code_hash, code)) {
        await client.query(
          `UPDATE password_reset_tokens
           SET attempts = attempts + 1,
               used_at = CASE WHEN attempts + 1 >= 5 THEN NOW() ELSE used_at END
           WHERE id = $1 AND used_at IS NULL AND attempts < 5`,
          [token.id]
        );
        return false;
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const { rows: updatedUsers } = await client.query(
        `UPDATE users SET password_hash = $1
         WHERE id = $2 AND role = 'RESTAURANT_ADMIN' AND active = TRUE
         RETURNING id`,
        [passwordHash, user.id]
      );
      if (!updatedUsers.length) return false;
      await client.query(
        'UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1 AND used_at IS NULL',
        [token.id]
      );
      return true;
    });
    if (!reset) return res.status(400).json({ error: 'Invalid or expired verification code' });
    return res.json({ message: 'Password reset successfully' });
  } catch (error) {
    return next(error);
  }
}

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

async function loginUser(req, res, allowedRoles, checkRoleAfterPassword = false) {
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
    ? 'lower(trim(email)) = $1'
    : `regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g') = ANY($1::text[])`;
  const roleFilter = checkRoleAfterPassword ? '' : ' AND role = ANY($2)';
  const { rows } = await pool.query(
    `SELECT * FROM users WHERE ${lookup}${roleFilter} LIMIT 2`,
    checkRoleAfterPassword
      ? [isEmail ? lookupValues[0] : lookupValues]
      : [isEmail ? lookupValues[0] : lookupValues, allowedRoles]
  );
  if (rows.length > 1) {
    return res.status(409).json({ error: 'Multiple accounts use this phone number. Sign in with email instead.' });
  }
  const user = rows[0];
  if (!user || !user.password_hash || !user.active) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const passwordMatches = BCRYPT_HASH_PATTERN.test(user.password_hash)
    && await bcrypt.compare(password, user.password_hash);
  if (!passwordMatches) return res.status(401).json({ error: 'Invalid credentials' });
  if (!allowedRoles.includes(user.role)) {
    return res.status(checkRoleAfterPassword ? 403 : 401).json({
      error: checkRoleAfterPassword ? 'Super Admin access is required' : 'Invalid credentials',
    });
  }
  const token = signToken(user);
  if (user.role === 'SUPER_ADMIN') {
    await pool.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, 'super_admin.login', 'user', $2, $3::jsonb)`,
      [user.id, String(user.id), JSON.stringify({ role: user.role })]
    );
  }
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
exports.superAdminLogin = (req, res, next) => loginUser(req, res, ['SUPER_ADMIN'], true).catch(next);

exports.forgotPassword = async (req, res, next) => {
  if (req.body?.role === 'RESTAURANT_ADMIN') return issueRestaurantAdminResetCode(req, res);
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address' });
    }
    console.log('Customer password reset diagnostic: RESEND_API_KEY loaded:', Boolean(process.env.RESEND_API_KEY));
    console.log(
      'Customer password reset diagnostic: from:',
      process.env.RESET_PASSWORD_FROM_EMAIL?.trim() || 'onboarding@resend.dev'
    );

    const { rows } = await pool.query(
      `SELECT id FROM users WHERE lower(trim(email)) = $1 AND role = 'CUSTOMER' LIMIT 1`,
      [email]
    );
    console.log('Customer password reset diagnostic: matching customer found:', rows.length > 0);
    if (!process.env.RESEND_API_KEY) {
      return res.status(503).json({ error: 'Password reset email delivery is not configured' });
    }
    if (!rows.length) {
      return res.json({ message: 'If a customer account exists for that email, a reset code has been sent.' });
    }

    const code = String(randomInt(0, 1000000)).padStart(6, '0');
    const codeHash = hashResetCode(code);
    await pool.query(
      `UPDATE users
       SET password_reset_code = $1, password_reset_expires_at = NOW() + INTERVAL '15 minutes',
           password_reset_attempts = 0
       WHERE id = $2 AND role = 'CUSTOMER'`,
      [codeHash, rows[0].id]
    );
    try {
      await sendPasswordResetEmail(email, code);
    } catch (error) {
      await pool.query(
        `UPDATE users
         SET password_reset_code = NULL, password_reset_expires_at = NULL, password_reset_attempts = 0
         WHERE id = $1 AND password_reset_code = $2`,
        [rows[0].id, codeHash]
      );
      console.error('Password reset email delivery failed:', error.message);
      return res.status(502).json({ error: 'Reset email could not be sent. Please try again later.' });
    }
    return res.json({ message: 'If a customer account exists for that email, a reset code has been sent.' });
  } catch (error) {
    return next(error);
  }
};

exports.verifyResetCode = verifyRestaurantAdminResetCode;

exports.resetPassword = async (req, res, next) => {
  if (req.body?.role === 'RESTAURANT_ADMIN') {
    return resetRestaurantAdminPassword(req, res, next);
  }
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const password = req.body?.password;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Enter a valid email address and 6-digit reset code' });
    }
    if (typeof password !== 'string' || password.trim().length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters long' });
    }

    const userResult = await pool.query(
      `SELECT id, password_reset_code
       FROM users
       WHERE lower(trim(email)) = $1 AND role = 'CUSTOMER'
         AND password_reset_expires_at > NOW() AND password_reset_attempts < 5
       LIMIT 1`,
      [email]
    );
    if (!userResult.rows.length) return res.status(400).json({ error: 'Invalid or expired reset code' });

    const codeHash = hashResetCode(code);
    const storedCodeHash = userResult.rows[0].password_reset_code;
    const codeMatches = typeof storedCodeHash === 'string' && /^[a-f0-9]{64}$/.test(storedCodeHash) &&
      timingSafeEqual(Buffer.from(storedCodeHash, 'hex'), Buffer.from(codeHash, 'hex'));
    if (!codeMatches) {
      await pool.query(
        `UPDATE users
         SET password_reset_attempts = password_reset_attempts + 1,
             password_reset_code = CASE WHEN password_reset_attempts + 1 >= 5 THEN NULL ELSE password_reset_code END,
             password_reset_expires_at = CASE WHEN password_reset_attempts + 1 >= 5 THEN NULL ELSE password_reset_expires_at END
         WHERE id = $1 AND password_reset_attempts < 5`,
        [userResult.rows[0].id]
      );
      return res.status(400).json({ error: 'Invalid or expired reset code' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query(
      `UPDATE users
       SET password_hash = $1, password_reset_code = NULL, password_reset_expires_at = NULL,
           password_reset_attempts = 0
       WHERE lower(trim(email)) = $2 AND role = 'CUSTOMER'
         AND password_reset_code = $3 AND password_reset_expires_at > NOW()
         AND password_reset_attempts < 5
       RETURNING id`,
      [passwordHash, email, codeHash]
    );
    if (!rows.length) return res.status(400).json({ error: 'Invalid or expired reset code' });
    return res.json({ message: 'Password reset successfully' });
  } catch (error) {
    return next(error);
  }
};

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
