-- Keep conversation metadata changes visible to connected chat clients.
alter publication supabase_realtime add table public.conversations;
