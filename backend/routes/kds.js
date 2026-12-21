const express = require('express');
const c = require('../controllers/kdsController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/queue', requireAuth, requireRole('KITCHEN_STAFF', 'RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.queue);
router.patch('/orders/:id/status', requireAuth, requireRole('KITCHEN_STAFF', 'RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.updateStatus);
router.get('/attendance', requireAuth, requireRole('KITCHEN_STAFF'), c.attendance);
router.post('/attendance/check-in', requireAuth, requireRole('KITCHEN_STAFF'), c.checkIn);
router.post('/attendance/check-out', requireAuth, requireRole('KITCHEN_STAFF'), c.checkOut);

module.exports = router;
