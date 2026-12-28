export function conversationCacheKey(userId) {
  return userId ? `vyro-conversations-${userId}` : "";
}

export function readConversationCache(storage, userId) {
  const key = conversationCacheKey(userId);
  if (!storage || !key) return [];
  try {
    const value = JSON.parse(storage.getItem(key) || "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((row) => row && typeof row === "object" && typeof row.id === "string")
      .map((row) => ({ ...row, messages: Array.isArray(row.messages) ? row.messages : [] }));
  } catch {
    return [];
  }
}

export function writeConversationCache(storage, userId, conversations) {
  const key = conversationCacheKey(userId);
  if (!storage || !key || !Array.isArray(conversations)) return false;
  try {
    storage.setItem(key, JSON.stringify(conversations));
    return true;
  } catch {
    return false;
  }
}

export function mergeConversationMessages(cached = [], remote = []) {
  const merged = new Map();
  for (const message of [...(Array.isArray(cached) ? cached : []), ...(Array.isArray(remote) ? remote : [])]) {
    if (!message || typeof message !== "object") continue;
    const id = message.id ?? message.client_message_id;
    if (id == null) continue;
    const key = String(id);
    merged.set(key, { ...(merged.get(key) || {}), ...message });
  }
  return [...merged.values()].sort((a, b) => {
    const timeA = Date.parse(a.created_at || a.createdAt || "") || 0;
    const timeB = Date.parse(b.created_at || b.createdAt || "") || 0;
    return timeA - timeB;
  });
}
