const { Router } = require('express');
const ctrl = require('../controllers/stats.controller');
const { authenticate } = require('../middlewares/auth');
const cacheRoute = require('../middlewares/cacheRoute');

const router = Router();

router.get('/', authenticate, cacheRoute('stats'), ctrl.get);

module.exports = router;