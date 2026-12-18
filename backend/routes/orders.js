const express = require('express');
const c = require('../controllers/orderController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.post('/', requireAuth, requireRole('CUSTOMER'), c.create);
router.get('/', c.listAll);
router.get('/my', requireAuth, requireRole('CUSTOMER'), c.myOrders);

module.exports = router;
