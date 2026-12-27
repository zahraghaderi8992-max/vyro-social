insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('vyro-ai-uploads','vyro-ai-uploads',false,null,null)
on conflict(id) do update set public=false,file_size_limit=null,allowed_mime_types=null;

drop policy if exists "Users upload own VYRO AI files" on storage.objects;
create policy "Users upload own VYRO AI files" on storage.objects for insert to authenticated
with check (bucket_id='vyro-ai-uploads' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users read own VYRO AI files" on storage.objects;
create policy "Users read own VYRO AI files" on storage.objects for select to authenticated
using (bucket_id='vyro-ai-uploads' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users delete own VYRO AI files" on storage.objects;
create policy "Users delete own VYRO AI files" on storage.objects for delete to authenticated
using (bucket_id='vyro-ai-uploads' and (storage.foldername(name))[1]=(select auth.uid())::text);
