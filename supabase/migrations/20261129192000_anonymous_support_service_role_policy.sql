drop policy if exists "Service role manages anonymous support ownership" on public.anonymous_support_message_owners;
create policy "Service role manages anonymous support ownership"
on public.anonymous_support_message_owners for all to service_role
using (true) with check (true);