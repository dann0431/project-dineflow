const express = require('express');
const c = require('../controllers/menuController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', c.list);
router.post('/', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.create);
router.patch('/:id', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.update);
router.put('/:id', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.update);
router.delete('/:id', requireAuth, requireRole('RESTAURANT_ADMIN', 'SUPER_ADMIN'), c.remove);

module.exports = router;
