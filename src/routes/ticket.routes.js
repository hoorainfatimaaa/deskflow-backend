const { Router } = require('express');
const ctrl = require('../controllers/ticket.controller');
const { authenticate, requireRole } = require('../middlewares/auth');
const { validateBody, validateQuery } = require('../middlewares/validate');
const v = require('../validators/ticket.validators');
const cacheRoute = require('../middlewares/cacheRoute');
const router = Router();

router.use(authenticate);

router.get('/', validateQuery(v.listTicketsQuery), cacheRoute('tickets'), ctrl.list);
router.post('/', validateBody(v.createTicketSchema), ctrl.create);
router.get('/:id', ctrl.get);
router.patch('/:id', requireRole('admin', 'agent'), validateBody(v.updateTicketSchema), ctrl.update);
router.patch('/:id/status', requireRole('admin', 'agent'), validateBody(v.changeStatusSchema), ctrl.changeStatus);
router.delete('/:id', requireRole('admin'), ctrl.remove);

router.get('/:id/comments', validateQuery(v.listCommentsQuery), ctrl.listComments);
router.post('/:id/comments', validateBody(v.createCommentSchema), ctrl.addComment);

module.exports = router;