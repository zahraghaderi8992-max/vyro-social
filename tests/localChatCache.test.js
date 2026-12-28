import test from 'node:test';
import assert from 'node:assert/strict';
import {
  conversationCacheKey,
  readConversationCache,
  writeConversationCache,
  mergeConversationMessages
} from '../src/modules/chat/localChatCache.js';

function createStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    values
  };
}

test('conversation cache is isolated by authenticated user', () => {
  assert.notEqual(conversationCacheKey('user-a'), conversationCacheKey('user-b'));
  const storage = createStorage();
  writeConversationCache(storage, 'user-a', [{ id: 'chat-a', messages: [] }]);
  assert.equal(readConversationCache(storage, 'user-b').length, 0);
  assert.equal(readConversationCache(storage, 'user-a')[0].id, 'chat-a');
});

test('conversation cache safely handles malformed and non-array data', () => {
  assert.deepEqual(readConversationCache(createStorage({ 'vyro-conversations-user-a': '{bad' }), 'user-a'), []);
  assert.deepEqual(readConversationCache(createStorage({ 'vyro-conversations-user-a': '{}' }), 'user-a'), []);
});

test('conversation cache normalizes missing message arrays', () => {
  const storage = createStorage({ 'vyro-conversations-user-a': JSON.stringify([{ id: 'chat-a' }, null, 'bad']) });
  assert.deepEqual(readConversationCache(storage, 'user-a'), [{ id: 'chat-a', messages: [] }]);
});

test('cached and remote messages merge by id without dropping offline history', () => {
  const merged = mergeConversationMessages(
    [{ id: 'm1', content: 'cached old', created_at: '2026-01-01T00:00:00Z' }],
    [
      { id: 'm2', content: 'remote latest', created_at: '2026-01-02T00:00:00Z' },
      { id: 'm1', content: 'remote updated', created_at: '2026-01-01T00:00:00Z' }
    ]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].content, 'remote updated');
  assert.equal(merged[1].id, 'm2');
});

test('cache writes fail safely when storage is unavailable', () => {
  assert.equal(writeConversationCache(null, 'user-a', []), false);
  assert.equal(writeConversationCache(createStorage(), '', []), false);
});
