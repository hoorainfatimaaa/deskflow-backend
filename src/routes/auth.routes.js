const { Router } = require('express');
const ctrl = require('../controllers/auth.controller');
const { validateBody } = require('../middlewares/validate');
const { authenticate } = require('../middlewares/auth');
const { registerSchema, loginSchema, refreshSchema } = require('../validators/auth.validators');
const loginRateLimit = require('../middlewares/loginRateLimit');
const router = Router();

router.post('/register', validateBody(registerSchema), ctrl.register);
router.post('/login', validateBody(loginSchema), loginRateLimit, ctrl.login);
router.post('/refresh', validateBody(refreshSchema), ctrl.refresh);
router.post('/logout', validateBody(refreshSchema), ctrl.logout);
router.get('/me', authenticate, ctrl.me);

module.exports = router;