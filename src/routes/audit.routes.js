const { Router } = require('express');
const ctrl = require('../controllers/audit.controller');
const { authenticate, requireRole } = require('../middlewares/auth');
const { validateQuery } = require('../middlewares/validate');
const { listAuditQuery } = require('../validators/audit.validators');

const router = Router();

router.get('/', authenticate, requireRole('admin'), validateQuery(listAuditQuery), ctrl.list);

module.exports = router;