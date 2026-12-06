const { z } = require('zod');
const { pagination } = require('./common');

const roleEnum = z.enum(['admin', 'agent', 'customer']);
const updateRoleSchema = z.object({ role: roleEnum });
const createUserSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(72),
  role: roleEnum,
});

const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    role: roleEnum.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((o) => Object.keys(o).length > 0, 'Provide at least one field');

const updateTenantSchema = z.object({
  name: z.string().trim().min(2).max(80),
});

const listUsersQuery = z.object({
  ...pagination,
  role: roleEnum.optional(),
  isActive: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});

module.exports = { createUserSchema, updateUserSchema, updateTenantSchema, listUsersQuery ,updateRoleSchema};