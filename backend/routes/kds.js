const express = require('express');
const c = require('../controllers/kdsController');
const inventory = require('../controllers/inventoryController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

function requireLocalDisplay(req, res, next) {
  const origin = req.get('origin') || '';
  const address = req.socket.remoteAddress || '';
  const localOrigin = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(origin);
  const loopbackAddress = address === '::1' || address === '127.0.0.1' || address.startsWith('::ffff:127.');
  if (process.env.NODE_ENV === 'production' || !localOrigin || !loopbackAddress) {
    return res.status(403).json({ error: 'Local display access is only available from localhost in development' });
  }
  return next();
}

router.get('/display/queue', requireLocalDisplay, c.displayQueue);
router.patch('/display/orders/:id/status', requireLocalDisplay, c.updateDisplayStatus);
router.get('/display/inventory', requireLocalDisplay, inventory.listDisplay);
router.patch('/display/inventory/:id/status', requireLocalDisplay, inventory.updateDisplayStatus);
router.post('/display/inventory/:id/restock', requireLocalDisplay, inventory.restockDisplay);
router.get('/queue', requireAuth, requireRole('KITCHEN_STAFF', 'RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.queue);
router.patch('/orders/:id/status', requireAuth, requireRole('KITCHEN_STAFF', 'RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.updateStatus);
router.get('/inventory', requireAuth, requireRole('KITCHEN_STAFF', 'RESTAURANT_ADMIN', 'SUPER_ADMIN'), inventory.listKds);
router.patch('/inventory/:id/status', requireAuth, requireRole('KITCHEN_STAFF', 'RESTAURANT_ADMIN', 'SUPER_ADMIN'), inventory.updateKdsStatus);
router.post('/inventory/:id/restock', requireAuth, requireRole('KITCHEN_STAFF', 'RESTAURANT_ADMIN', 'SUPER_ADMIN'), inventory.restockKds);
router.get('/attendance', requireAuth, requireRole('KITCHEN_STAFF'), c.attendance);
router.post('/attendance/check-in', requireAuth, requireRole('KITCHEN_STAFF'), c.checkIn);
router.post('/attendance/check-out', requireAuth, requireRole('KITCHEN_STAFF'), c.checkOut);

module.exports = router;
