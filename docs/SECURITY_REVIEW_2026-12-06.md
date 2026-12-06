# VYRO security review — 2026-12-06

This is a read-only review of the connected Supabase project and the checked-in chat client. It records verified findings; it does not claim that every application workflow has been penetration-tested.

## Chat data protections verified

- Row-level security is enabled on the chat-related public tables inspected: conversations, conversation members, messages, message reactions, read receipts, pins, per-user conversation settings, saved-message tables, sticker-pack tables, and blocked users.
- Message insert, update, and delete policies require the authenticated user to be the message sender and a member of the conversation.
- Conversation file uploads require the uploader's user ID in the first storage path segment and a conversation they belong to in the second segment. Reads are limited to members of that conversation.
- Saved-message items and notes are scoped to the authenticated user's own rows.
- The client UI now mirrors sender-only message edit/delete permissions. Admin moderation is not currently granted by the messages table policies.

## Findings requiring a separate, carefully tested change

### 1. Profile table exposes fields beyond the public profile surface

The profiles readable policy allows public row reads, and both anon and authenticated currently have table-level SELECT privileges. The table includes invite_code, invited_by, account_status, and admin_permissions in addition to public profile fields. These columns can therefore be queried directly by clients, even if the VYRO UI does not display them.

**Recommended remediation:** replace broad table SELECT with a public-profile view containing only public fields; provide self-only RPC access for a user's own referral/account context and an owner/admin-authorized RPC for protected user-management fields; update embedded profile reads before revoking the broad grant. Do not simply revoke SELECT without migrating the app queries, because current profile lookups and embedded relations depend on the table.

### 2. Leaked-password protection is disabled

Supabase Security Advisor reports that leaked-password protection is disabled. Enable it in Auth security settings after checking the expected sign-up and password-change experience.

### 3. AI quota RPC is SECURITY DEFINER and callable by authenticated users

Security Advisor reports public.vyro_consume_ai_quota(text,text) as an exposed SECURITY DEFINER function. The current function checks auth.uid(), validates the service and usage kind, and derives the usage owner from the authenticated user rather than accepting a caller-supplied user ID. This appears intentionally designed to update quota rows despite RLS, but its exposure and grants should be reviewed; do not remove SECURITY DEFINER without replacing the quota write path.

### 4. Private chat storage has no server-side size or MIME limits

The chat-files bucket is private and its object policies scope uploads/reads to the conversation, but its storage configuration currently has no file-size limit or allowed-MIME list. The file input's accept attribute is only a UI hint and can be bypassed by direct API calls.

**Recommended remediation:** choose product-level maximum sizes and an explicit allowlist for supported image, video, audio, document, and archive types, then enforce them in the bucket configuration and test legitimate file types before rollout.

### 5. RLS policy performance warnings

Security Advisor reports repeated per-row auth-function evaluation in sticker-pack and blocked-user policies. These can be optimized by wrapping stable auth calls such as auth.uid() in scalar subqueries, with policy-by-policy regression checks.

## Telegram iOS parity status

The checked-in chat stylesheet still identifies itself as inspired by Telegram Android 13.1.1. The server-side search and sender-permission fixes do not constitute an iOS visual redesign or complete Telegram feature parity. A deliberate iOS-oriented responsive pass and device-level review remain outstanding.

## Known chat capability gaps

- Offline outbox currently persists text messages only; attachments, voice messages, and video notes are not queued.
- Message search now queries the active conversation on the server and is RLS-scoped, with a 100-result cap; advanced filters, ranking, and full-text indexing are not implemented.
- No live audio/video calling or end-to-end encryption implementation was verified.
- Ten automated tests now cover message insert, idempotent retry, error propagation, input validation, Saved Messages note creation/listing, and conversation-scoped history search. They do not replace two-account integration tests or load tests.

## Changes made during this review

- Aligned message edit/delete UI actions with the sender-only RLS policy.
- Added safe ownership/online checks and guaranteed busy-state cleanup for text-message edit failures.
- Added Node built-in tests for message persistence and retry idempotency, and wired them into the web workflow.
- No Supabase schema or policy changes were made during this read-only security review.
