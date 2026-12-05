exports.tenantRoom = (tenantId) => `tenant:${tenantId}`;
exports.staffRoom = (tenantId) => `tenant:${tenantId}:staff`;
exports.userRoom = (tenantId, userId) => `tenant:${tenantId}:user:${userId}`;
exports.ticketRoom = (ticketId) => `ticket:${ticketId}`;