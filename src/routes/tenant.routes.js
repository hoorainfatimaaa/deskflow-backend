const { Router } = require('express');
const ctrl = require('../controllers/tenant.controller');
const { authenticate, requireRole } = require('../middlewares/auth');
const { validateBody } = require('../middlewares/validate');
const { updateTenantSchema } = require('../validators/user.validators');

const router = Router();

router.use(authenticate);
router.get('/me', ctrl.getMine);
router.patch('/me', requireRole('admin'), validateBody(updateTenantSchema), ctrl.updateMine);

module.exports = router;