const jwt = require('jsonwebtoken');

function getSecret() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not configured');
  return process.env.JWT_SECRET;
}

function signToken(user) {
  return jwt.sign(
    {
      userId: user.id,
      role: user.role,
      restaurantId: user.restaurant_id ?? user.restaurantId ?? null,
      venueId: user.venue_id ?? user.venueId ?? null,
    },
    getSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
  );
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  try {
    req.user = jwt.verify(token, getSecret());
    return next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(...roles) {
  const allowed = roles.flat();
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!allowed.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    return next();
  };
}

function requireSameRestaurant(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (req.user.role === 'SUPER_ADMIN') return next();

  const requested = req.params.restaurantId || req.params.id || req.body?.restaurant_id;
  if (requested && req.user.restaurantId && Number(requested) !== Number(req.user.restaurantId)) {
    return res.status(403).json({ error: 'Restaurant access denied' });
  }
  return next();
}

module.exports = { signToken, requireAuth, requireRole, requireSameRestaurant };
