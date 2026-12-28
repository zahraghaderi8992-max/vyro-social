drop policy if exists "Users can read enabled model catalog" on public.vyro_ai_model_catalog;
create policy "Users can read model catalog" on public.vyro_ai_model_catalog for select to authenticated using (true);
alter table public.vyro_ai_preferences
  add column if not exists selected_media_model_id text references public.vyro_ai_model_catalog(id) on delete set null;
