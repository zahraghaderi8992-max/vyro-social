import test from 'node:test';
import assert from 'node:assert/strict';
import createChatRepository from '../src/modules/chat/chatRepository.js';

function makeClient({ insertResult, lookupResult } = {}) {
  const calls = [];
  return {
    calls,
    from(table) {
      assert.equal(table, 'messages');
      return {
        insert(payload) {
          calls.push({ method: 'insert', payload });
          return {
            select(columns) {
              calls.push({ method: 'insert.select', columns });
              return { single: async () => insertResult };
            }
          };
        },
        select(columns) {
          calls.push({ method: 'select', columns });
          return {
            eq(column, value) {
              calls.push({ method: 'eq', column, value });
              return {
                eq(nextColumn, nextValue) {
                  calls.push({ method: 'eq', column: nextColumn, value: nextValue });
                  return { maybeSingle: async () => lookupResult };
                }
              };
            }
          };
        }
      };
    }
  };
}

function makeSearchClient(searchResult) {
  const calls = [];
  const builder = {
    eq(column, value) {
      calls.push({ method: 'eq', column, value });
      return builder;
    },
    ilike(column, value) {
      calls.push({ method: 'ilike', column, value });
      return builder;
    },
    order(column, options) {
      calls.push({ method: 'order', column, options });
      return builder;
    },
    limit(limit) {
      calls.push({ method: 'limit', limit });
      return Promise.resolve(searchResult);
    }
  };
  return {
    calls,
    from(table) {
      assert.equal(table, 'messages');
      return {
        select(columns) {
          calls.push({ method: 'select', columns });
          return builder;
        }
      };
    }
  };
}

function makeSavedItemsClient({ insertResult, selectResult } = {}) {
  const calls = [];
  return {
    calls,
    from(table) {
      assert.equal(table, 'saved_message_items');
      return {
        insert(payload) {
          calls.push({ method: 'insert', payload });
          return {
            select(columns) {
              calls.push({ method: 'insert.select', columns });
              return { single: async () => insertResult };
            }
          };
        },
        select(columns) {
          calls.push({ method: 'select', columns });
          return {
            eq(column, value) {
              calls.push({ method: 'eq', column, value });
              return {
                order(orderColumn, options) {
                  calls.push({ method: 'order', column: orderColumn, options });
                  return {
                    limit(limit) {
                      calls.push({ method: 'limit', limit });
                      return Promise.resolve(selectResult);
                    }
                  };
                }
              };
            }
          };
        }
      };
    }
  };
}

const message = {
  conversationId: '11111111-1111-4111-8111-111111111111',
  senderId: '22222222-2222-4222-8222-222222222222',
  content: 'hello',
  messageType: 'text',
  clientMessageId: '33333333-3333-4333-8333-333333333333'
};

test('sendMessage inserts a message with its stable client id', async () => {
  const expected = { id: 'message-1', created_at: '2026-12-06T10:00:00Z', client_message_id: message.clientMessageId };
  const client = makeClient({ insertResult: { data: expected, error: null } });
  const result = await createChatRepository(client).sendMessage(message);

  assert.deepEqual(result, expected);
  assert.deepEqual(client.calls[0].payload, {
    conversation_id: message.conversationId,
    sender_id: message.senderId,
    content: message.content,
    file_url: null,
    message_type: 'text',
    client_message_id: message.clientMessageId
  });
});

test('sendMessage resolves a duplicate retry by looking up the stable client id', async () => {
  const expected = { id: 'message-existing', created_at: '2026-12-06T10:00:00Z', client_message_id: message.clientMessageId };
  const duplicateError = { code: '23505', message: 'duplicate key' };
  const client = makeClient({
    insertResult: { data: null, error: duplicateError },
    lookupResult: { data: expected, error: null }
  });

  const result = await createChatRepository(client).sendMessage(message);

  assert.deepEqual(result, expected);
  assert.ok(client.calls.some(call => call.method === 'eq' && call.column === 'sender_id' && call.value === message.senderId));
  assert.ok(client.calls.some(call => call.method === 'eq' && call.column === 'client_message_id' && call.value === message.clientMessageId));
});

test('sendMessage propagates non-duplicate database errors', async () => {
  const databaseError = { code: '42501', message: 'not a conversation member' };
  const client = makeClient({ insertResult: { data: null, error: databaseError } });

  await assert.rejects(
    createChatRepository(client).sendMessage(message),
    error => error === databaseError
  );
});

test('sendMessage rejects missing conversation or sender before making a request', async () => {
  const client = makeClient({ insertResult: { data: null, error: null } });
  const repository = createChatRepository(client);

  await assert.rejects(repository.sendMessage({ ...message, conversationId: null }), /گفت‌وگو یا فرستنده مشخص نیست/);
  await assert.rejects(repository.sendMessage({ ...message, senderId: null }), /گفت‌وگو یا فرستنده مشخص نیست/);
  assert.equal(client.calls.length, 0);
});

test('repository without a client reports an unavailable database connection', () => {
  const repository = createChatRepository(null);
  assert.throws(() => repository.sendMessage(message), /اتصال پایگاه داده در دسترس نیست/);
});


test('saveSelfMessage trims text and stores a per-user note', async () => {
  const expected = { id: 'saved-1', content: 'remember this', message_type: 'text' };
  const client = makeSavedItemsClient({ insertResult: { data: expected, error: null } });
  const result = await createChatRepository(client).saveSelfMessage({
    userId: '22222222-2222-4222-8222-222222222222',
    content: '  remember this  '
  });

  assert.deepEqual(result, expected);
  assert.deepEqual(client.calls[0].payload, {
    user_id: '22222222-2222-4222-8222-222222222222',
    content: 'remember this',
    message_type: 'text',
    metadata: { origin: 'self-chat' }
  });
});

test('saveSelfMessage rejects empty notes without writing to the database', async () => {
  const client = makeSavedItemsClient({ insertResult: { data: null, error: null } });
  await assert.rejects(
    createChatRepository(client).saveSelfMessage({ userId: '22222222-2222-4222-8222-222222222222', content: '   ' }),
    /متن پیام خالی است/
  );
  assert.equal(client.calls.length, 0);
});

test('listSavedItems returns only the requested user rows and applies its limit', async () => {
  const rows = [{ id: 'saved-1', content: 'private note', file_url: null, message_type: 'text', created_at: '2026-12-06T10:00:00Z' }];
  const client = makeSavedItemsClient({ selectResult: { data: rows, error: null } });
  const result = await createChatRepository(client).listSavedItems('22222222-2222-4222-8222-222222222222', 25);

  assert.equal(result.length, 1);
  assert.equal(result[0].content, 'private note');
  assert.ok(client.calls.some(call => call.method === 'eq' && call.column === 'user_id' && call.value === '22222222-2222-4222-8222-222222222222'));
  assert.ok(client.calls.some(call => call.method === 'limit' && call.limit === 25));
});


test('searchMessages searches only the selected conversation and bounds the result count', async () => {
  const rows = [{ id: 'message-search-1', content: 'hello world', sender_id: message.senderId }];
  const client = makeSearchClient({ data: rows, error: null });
  const result = await createChatRepository(client).searchMessages({
    conversationId: message.conversationId,
    query: ' hello ',
    limit: 500
  });

  assert.deepEqual(result, rows);
  assert.ok(client.calls.some(call => call.method === 'eq' && call.column === 'conversation_id' && call.value === message.conversationId));
  assert.ok(client.calls.some(call => call.method === 'ilike' && call.column === 'content' && call.value === '%hello%'));
  assert.ok(client.calls.some(call => call.method === 'limit' && call.limit === 100));
});

test('searchMessages returns an empty list without querying when the query is blank', async () => {
  const client = makeSearchClient({ data: [], error: null });
  const result = await createChatRepository(client).searchMessages({ conversationId: message.conversationId, query: '   ' });

  assert.deepEqual(result, []);
  assert.equal(client.calls.length, 0);
});
