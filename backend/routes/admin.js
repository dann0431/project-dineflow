const express = require('express');
const c = require('../controllers/adminController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.patch('/orders/:id/verify-payment', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.verifyPayment);
router.patch('/orders/:id/dispatch-kds', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.dispatchKds);
router.get('/shifts', requireAuth, requireRole('RESTAURANT_ADMIN', 'KITCHEN_STAFF', 'SUPER_ADMIN'), c.listShifts);
router.post('/shifts', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.createShift);
router.get('/analytics', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.analytics);

module.exports = router;
