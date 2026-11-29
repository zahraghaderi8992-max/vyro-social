create index if not exists anonymous_support_messages_reply_by_idx on public.anonymous_support_messages(reply_by);
create index if not exists blocked_users_blocked_user_id_idx on public.blocked_users(blocked_user_id);
create index if not exists chat_sticker_pack_items_owner_id_idx on public.chat_sticker_pack_items(owner_id);
create index if not exists vyro_ai_messages_user_id_idx on public.vyro_ai_messages(user_id);