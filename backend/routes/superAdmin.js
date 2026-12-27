const express = require('express');
const c = require('../controllers/superAdminController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireRole('SUPER_ADMIN'));
router.get('/overview', c.overview);
router.get('/users', c.users);
router.get('/venues', c.venues);
router.get('/restaurants', c.restaurants);
router.get('/audit-logs', c.auditLogs);
router.get('/settings', c.settings);
router.put('/settings', c.updateSettings);
router.get('/billing', c.billing);
router.put('/billing/:venueId', c.updateBilling);

module.exports = router;
