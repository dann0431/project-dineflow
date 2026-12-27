const express = require('express');
const c = require('../controllers/inventoryController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
const adminRoles = ['RESTAURANT_ADMIN', 'SUPER_ADMIN'];

router.get('/movements', requireAuth, requireRole(...adminRoles), c.movements);
router.get('/alerts', requireAuth, requireRole(...adminRoles), c.alerts);
router.patch('/alerts/:id/acknowledge', requireAuth, requireRole(...adminRoles), c.acknowledgeAlert);
router.get('/', requireAuth, requireRole(...adminRoles), c.listAdmin);
router.post('/:id/restock', requireAuth, requireRole(...adminRoles), c.restock);

module.exports = router;
