const express = require('express');
const c = require('../controllers/kdsController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/queue', requireAuth, requireRole('KITCHEN_STAFF', 'RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.queue);
router.patch('/orders/:id/status', requireAuth, requireRole('KITCHEN_STAFF', 'RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.updateStatus);

module.exports = router;
