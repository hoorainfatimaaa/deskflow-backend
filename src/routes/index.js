const { Router } = require('express');
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const tenantRoutes = require('./tenant.routes');
const ticketRoutes = require('./ticket.routes');
const statsRoutes = require('./stats.routes');
const router = Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/tenants', tenantRoutes);
router.use('/tickets', ticketRoutes);
router.use('/stats', statsRoutes);

module.exports = router;