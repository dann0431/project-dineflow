const express = require('express');
const c = require('../controllers/orderController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.post('/', requireAuth, requireRole('CUSTOMER'), c.create);
router.get('/', requireAuth, requireRole('RESTAURANT_ADMIN', 'KITCHEN_STAFF', 'SUPER_ADMIN'), c.listAll);
router.get('/my', requireAuth, requireRole('CUSTOMER'), c.myOrders);
router.patch('/:id', requireAuth, requireRole('RESTAURANT_ADMIN', 'KITCHEN_STAFF', 'SUPER_ADMIN'), c.updateStatus);
router.patch('/:id/customer', requireAuth, requireRole('CUSTOMER'), c.updateCustomerOrder);

module.exports = router;
