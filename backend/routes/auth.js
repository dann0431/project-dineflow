const express = require('express');
const c = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/register', c.register);
router.post('/login', c.customerLogin);
router.post('/login/customer', c.customerLogin);
router.post('/login/admin', c.adminLogin);
router.post('/login/super-admin', c.superAdminLogin);
router.post('/customer/register', c.register);
router.post('/customer/login', c.customerLogin);
router.post('/admin/login', c.adminLogin);
router.post('/super-admin/login', c.superAdminLogin);
router.post('/forgot-password', c.forgotPassword);
router.post('/verify-reset-code', c.verifyResetCode);
router.post('/reset-password', c.resetPassword);
router.post('/kds/login', c.kdsLogin);
router.post('/kds/pin', c.kdsLogin);
router.get('/me', requireAuth, c.me);
router.get('/session', requireAuth, c.me);

module.exports = router;
