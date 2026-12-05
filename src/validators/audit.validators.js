const { z } = require('zod');
const { objectId, pagination } = require('./common');

const listAuditQuery = z.object({
  ...pagination,
  type: z.enum(['ticket.created', 'ticket.status_changed', 'comment.added']).optional(),
  ticketId: objectId.optional(),
});

module.exports = { listAuditQuery };