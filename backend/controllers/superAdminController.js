const pool = require('../config/db');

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
    const { rows } = await pool.query('SELECT * FROM audit_logs ORDER BY id DESC');
    res.json(rows);
  } catch (err) { next(err); }
};
