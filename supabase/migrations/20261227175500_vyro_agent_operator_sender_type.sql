alter table public.vyro_agent_messages drop constraint if exists vyro_agent_messages_sender_type_check;
alter table public.vyro_agent_messages add constraint vyro_agent_messages_sender_type_check
check (sender_type in ('owner','operator','agent','system'));
