const { Router } = require('express');
const ctrl = require('../controllers/user.controller');
const { authenticate, requireRole } = require('../middlewares/auth');
const { validateBody, validateQuery } = require('../middlewares/validate');
const { createUserSchema, updateUserSchema, listUsersQuery ,updateRoleSchema} = require('../validators/user.validators');

const router = Router();

router.use(authenticate, requireRole('admin'));

router.post('/', validateBody(createUserSchema), ctrl.create);
router.get('/', validateQuery(listUsersQuery), ctrl.list);
router.get('/:id', ctrl.get);
router.patch('/:id', validateBody(updateUserSchema), ctrl.update);
router.patch('/:id/role', validateBody(updateRoleSchema), ctrl.updateRole);
router.delete('/:id', ctrl.remove);

module.exports = router;