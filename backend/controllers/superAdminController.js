const pool = require('../config/db');

const SETTINGS_FIELDS = [
  'platform_name',
  'default_currency',
  'default_language',
  'support_email',
  'maintenance_mode',
  'allow_new_registrations',
];
const BILLING_FIELDS = [
  'plan_name',
  'status',
  'monthly_price_etb',
  'billing_cycle',
  'next_billing_date',
];

async function withTransaction(work) {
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
        console.error('Super Admin transaction rollback failed:', rollbackError);
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

async function recordAuditLog(client, actorUserId, action, entityType, entityId, details) {
  await client.query(
    `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [actorUserId, action, entityType, String(entityId), JSON.stringify(details)]
  );
}

function isObjectBody(body) {
  return body !== null && typeof body === 'object' && !Array.isArray(body);
}

function hasOnlyFields(body, allowedFields) {
  return Object.keys(body).every((field) => allowedFields.includes(field));
}

function isValidIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

exports.overview = async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM restaurants) AS restaurant_count,
        (SELECT COUNT(*) FROM users) AS user_count,
        (SELECT COUNT(*) FROM orders) AS order_count,
        (SELECT COUNT(*) FROM feedback) AS feedback_count
    `);
    res.json(rows[0]);
  } catch (err) { next(err); }
};

exports.users = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id,name,email,phone,role,restaurant_id,venue_id,active,created_at
       FROM users ORDER BY id ASC`
    );
    res.json(rows);
  } catch (err) { next(err); }
};

exports.restaurants = async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM restaurants ORDER BY id ASC');
    res.json(rows);
  } catch (err) { next(err); }
};

exports.venues = async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM venues ORDER BY id ASC');
    res.json(rows);
  } catch (err) { next(err); }
};

exports.auditLogs = async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT logs.id, logs.actor_user_id, users.name AS actor_name, logs.action,
             logs.entity_type, logs.entity_id, logs.details, logs.created_at
      FROM audit_logs logs
      LEFT JOIN users ON users.id = logs.actor_user_id
      ORDER BY logs.created_at DESC, logs.id DESC
    `);
    res.json(rows);
  } catch (err) { next(err); }
};

exports.settings = async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT platform_name, default_currency, default_language, support_email,
             maintenance_mode, allow_new_registrations, updated_by, updated_at
      FROM system_settings
      WHERE id = 1
    `);
    if (!rows.length) return res.status(500).json({ error: 'Platform settings are not initialized' });
    return res.json({ settings: rows[0] });
  } catch (err) { return next(err); }
};

exports.updateSettings = async (req, res, next) => {
  try {
    const body = req.body;
    if (!isObjectBody(body) || !hasOnlyFields(body, SETTINGS_FIELDS) ||
      !SETTINGS_FIELDS.every((field) => Object.prototype.hasOwnProperty.call(body, field))) {
      return res.status(400).json({ error: 'All supported settings fields are required' });
    }
    const platformName = typeof body.platform_name === 'string' ? body.platform_name.trim() : '';
    const currency = body.default_currency;
    const language = body.default_language;
    const supportEmail = typeof body.support_email === 'string' ? body.support_email.trim() : null;
    if (!platformName || platformName.length > 120) {
      return res.status(400).json({ error: 'Platform name must be between 1 and 120 characters' });
    }
    if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) {
      return res.status(400).json({ error: 'Default currency must be a three-letter uppercase code' });
    }
    if (!['en', 'am'].includes(language)) {
      return res.status(400).json({ error: 'Default language must be en or am' });
    }
    if (supportEmail === null ||
      (supportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail))) {
      return res.status(400).json({ error: 'Support email must be a valid email address or blank' });
    }
    if (typeof body.maintenance_mode !== 'boolean' ||
      typeof body.allow_new_registrations !== 'boolean') {
      return res.status(400).json({ error: 'Maintenance and registration settings must be boolean values' });
    }

    const settings = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `UPDATE system_settings
         SET platform_name = $1, default_currency = $2, default_language = $3,
             support_email = $4, maintenance_mode = $5, allow_new_registrations = $6,
             updated_by = $7, updated_at = NOW()
         WHERE id = 1
         RETURNING platform_name, default_currency, default_language, support_email,
                   maintenance_mode, allow_new_registrations, updated_by, updated_at`,
        [
          platformName,
          currency,
          language,
          supportEmail || null,
          body.maintenance_mode,
          body.allow_new_registrations,
          req.user.userId,
        ]
      );
      if (!rows.length) {
        const error = new Error('Platform settings are not initialized');
        error.status = 500;
        throw error;
      }
      await recordAuditLog(
        client,
        req.user.userId,
        'settings.updated',
        'system_settings',
        1,
        { fields: SETTINGS_FIELDS }
      );
      return rows[0];
    });
    return res.json({ settings });
  } catch (err) { return next(err); }
};

exports.billing = async (req, res, next) => {
  try {
    const [summaryResult, subscriptionsResult] = await Promise.all([
      pool.query(`
        SELECT COUNT(*) FILTER (WHERE status = 'active')::int AS active_count,
               COUNT(*) FILTER (WHERE status = 'trial')::int AS trial_count,
               COUNT(*) FILTER (WHERE status = 'past_due')::int AS past_due_count,
               COALESCE(SUM(monthly_price_etb) FILTER (WHERE status = 'active'), 0)::numeric
                 AS monthly_recurring_etb
        FROM venue_subscriptions
      `),
      pool.query(`
        SELECT venues.id AS venue_id, venues.name AS venue_name,
               subscriptions.id AS subscription_id, subscriptions.plan_name,
               subscriptions.status, subscriptions.monthly_price_etb,
               subscriptions.billing_cycle, subscriptions.next_billing_date,
               subscriptions.last_paid_at, subscriptions.updated_at
        FROM venues
        LEFT JOIN venue_subscriptions subscriptions ON subscriptions.venue_id = venues.id
        ORDER BY venues.id
      `),
    ]);
    return res.json({
      summary: summaryResult.rows[0],
      subscriptions: subscriptionsResult.rows,
    });
  } catch (err) { return next(err); }
};

exports.updateBilling = async (req, res, next) => {
  try {
    const venueId = Number(req.params.venueId);
    if (!Number.isSafeInteger(venueId) || venueId < 1) {
      return res.status(400).json({ error: 'A valid venue id is required' });
    }
    const body = req.body;
    if (!isObjectBody(body) || !hasOnlyFields(body, BILLING_FIELDS) ||
      !BILLING_FIELDS.every((field) => Object.prototype.hasOwnProperty.call(body, field))) {
      return res.status(400).json({ error: 'All supported subscription fields are required' });
    }
    if (!['Starter', 'Pro', 'Enterprise'].includes(body.plan_name)) {
      return res.status(400).json({ error: 'Plan must be Starter, Pro, or Enterprise' });
    }
    if (!['active', 'trial', 'past_due', 'cancelled'].includes(body.status)) {
      return res.status(400).json({ error: 'Subscription status is invalid' });
    }
    if (!['monthly', 'annual'].includes(body.billing_cycle)) {
      return res.status(400).json({ error: 'Billing cycle must be monthly or annual' });
    }
    const price = typeof body.monthly_price_etb === 'number' ||
      (typeof body.monthly_price_etb === 'string' && body.monthly_price_etb.trim())
      ? Number(body.monthly_price_etb)
      : Number.NaN;
    if (!Number.isFinite(price) || price < 0 || price > 9999999999.99 ||
      Math.abs(price * 100 - Math.round(price * 100)) > 1e-8) {
      return res.status(400).json({ error: 'Monthly price must be a non-negative ETB amount with up to two decimals' });
    }
    const nextBillingDate = body.next_billing_date === '' ? null : body.next_billing_date;
    if (nextBillingDate !== null && !isValidIsoDate(nextBillingDate)) {
      return res.status(400).json({ error: 'Next billing date must be a valid YYYY-MM-DD date or blank' });
    }

    const subscription = await withTransaction(async (client) => {
      const { rows: venues } = await client.query(
        'SELECT id FROM venues WHERE id = $1 FOR KEY SHARE',
        [venueId]
      );
      if (!venues.length) {
        const error = new Error('Venue not found');
        error.status = 404;
        throw error;
      }
      const { rows } = await client.query(
        `INSERT INTO venue_subscriptions
           (venue_id, plan_name, status, monthly_price_etb, billing_cycle,
            next_billing_date, updated_by, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
         ON CONFLICT (venue_id) DO UPDATE SET
           plan_name = EXCLUDED.plan_name,
           status = EXCLUDED.status,
           monthly_price_etb = EXCLUDED.monthly_price_etb,
           billing_cycle = EXCLUDED.billing_cycle,
           next_billing_date = EXCLUDED.next_billing_date,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()
         RETURNING id, venue_id, plan_name, status, monthly_price_etb,
                   billing_cycle, next_billing_date, last_paid_at, updated_by, updated_at`,
        [
          venueId,
          body.plan_name,
          body.status,
          price,
          body.billing_cycle,
          nextBillingDate,
          req.user.userId,
        ]
      );
      await recordAuditLog(
        client,
        req.user.userId,
        'billing.updated',
        'venue_subscription',
        venueId,
        {
          plan_name: body.plan_name,
          status: body.status,
          monthly_price_etb: price,
          billing_cycle: body.billing_cycle,
          next_billing_date: nextBillingDate,
        }
      );
      return rows[0];
    });
    return res.json({ subscription });
  } catch (err) { return next(err); }
};
