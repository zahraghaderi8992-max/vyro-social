# Chat module contract

The module is framework-independent and receives an already-authenticated Supabase client. It must never create a second client or embed credentials.

Exports:
- `createChatRepository(client)`
- `listConversations(userId, currentUsername)`
- `sendMessage({ conversationId, senderId, content, fileUrl, messageType, clientMessageId })`
- `searchMessages({ conversationId, query, limit })`
- `saveSelfMessage({ userId, content })`
- `listSavedItems(userId, limit)`

## Voice and video calls

- `ChatCalls.jsx` provides one-to-one audio/video calling through browser WebRTC.
- Supabase Realtime private topics use per-recipient topics; RLS on `realtime.messages` verifies that sender and recipient belong to the same conversation and that the signal is addressed to the recipient.
- TURN shared secrets stay in Supabase Edge Function secrets. The `vyro-turn-credentials` Edge Function issues short-lived Coturn REST API credentials. If TURN is not configured, the client falls back to public STUN and some network combinations may fail.
- Calls require a foreground authenticated web session and HTTPS. Background push ringing, group calls, and persistent call history are not implemented.
- See `docs/CHAT_CALLS_SETUP_FA.md` for TURN setup and two-account acceptance tests.

## Message persistence and retries

- `sendMessage` requires a conversation ID and sender ID. The database RLS policy verifies that the authenticated user is the sender and a member of the conversation.
- `searchMessages` searches message content within one conversation, uses the authenticated member's RLS scope, and caps each request at 100 results.
- The optional `clientMessageId` is a stable UUID stored in `messages.client_message_id`. The unique index on `(sender_id, client_message_id)` prevents duplicate messages when a request is retried after an uncertain network response.
- When an insert returns a duplicate-key error and a client ID was supplied, the repository looks up and returns the already-created message. Other database errors are propagated unchanged.
- The app-shell offline outbox currently queues **text messages only** in device-local storage. File attachments, voice messages, and video notes are not yet queued for offline upload.

## Permissions

- Current database RLS allows a message sender to edit or delete their own messages. It does not grant message moderation to admins. The UI now follows this rule rather than presenting actions that the database will reject.
- Conversation members can read messages and shared conversation files. Reactions, read receipts, pins, and per-user conversation settings are scoped by membership and/or the authenticated user.

## Tests

Run the isolated repository tests with `npm test`. The web deployment workflow runs this test command before building the site.

## Data handling

The caller owns UI state and notifications. File paths are converted to short-lived signed URLs only for display; stored database values remain storage paths. The repository propagates the original database error so the caller can decide how to present it.

Tables used: `conversation_members`, `conversations`, `messages`, `saved_message_items`; storage bucket: `chat-files`.
