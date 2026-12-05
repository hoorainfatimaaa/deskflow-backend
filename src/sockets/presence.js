// tenantId -> Map(userId -> { id, name, role, sockets:Set })
const online = new Map();

function add(tenantId, user, socketId) {
  if (!online.has(tenantId)) online.set(tenantId, new Map());
  const users = online.get(tenantId);
  const entry = users.get(user.id) || { id: user.id, name: user.name, role: user.role, sockets: new Set() };
  entry.sockets.add(socketId);
  users.set(user.id, entry);
}

function remove(tenantId, userId, socketId) {
  const users = online.get(tenantId);
  const entry = users?.get(userId);
  if (!entry) return;
  entry.sockets.delete(socketId);
  if (entry.sockets.size === 0) users.delete(userId);
  if (users.size === 0) online.delete(tenantId);
}

function list(tenantId) {
  return [...(online.get(tenantId)?.values() || [])].map(({ id, name, role }) => ({ id, name, role }));
}

module.exports = { add, remove, list };