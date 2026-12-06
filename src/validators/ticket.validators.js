const { z } = require('zod');
const { objectId, pagination } = require('./common');

const priorityEnum = z.enum(['low', 'medium', 'high']);
const statusEnum = z.enum(['open', 'in_progress', 'resolved', 'closed']);

const createTicketSchema = z.object({
  title: z.string().trim().min(3).max(150),
  description: z.string().trim().min(1).max(5000),
  priority: priorityEnum.default('medium'),
  assigneeId: objectId.optional(),
});

const updateTicketSchema = z
  .object({
    title: z.string().trim().min(3).max(150).optional(),
    description: z.string().trim().min(1).max(5000).optional(),
    priority: priorityEnum.optional(),
    assigneeId: objectId.nullable().optional(),
    status: statusEnum.optional(),
  })
  .refine((o) => Object.keys(o).length > 0, 'Provide at least one field');

const changeStatusSchema = z.object({ status: statusEnum });

const listTicketsQuery = z.object({
  ...pagination,
  status: statusEnum.optional(),
  priority: priorityEnum.optional(),
  assignee: objectId.optional(),
  search: z.string().trim().min(1).max(100).optional(),
});

const createCommentSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});

const listCommentsQuery = z.object({ ...pagination });

module.exports = {
  createTicketSchema,
  updateTicketSchema,
  changeStatusSchema,
  listTicketsQuery,
  createCommentSchema,
  listCommentsQuery,
};