alter table public.profiles add column if not exists is_verified boolean not null default false;
create or replace function public.prevent_profile_verification_self_change()
returns trigger language plpgsql set search_path = public as $function$
begin
 if current_user='authenticated' and new.is_verified is distinct from old.is_verified and auth.uid() is not null then
  raise exception 'Verification status cannot be changed from the client';
 end if;
 return new;
end;
$function$;
drop trigger if exists prevent_profile_verification_self_change on public.profiles;
create trigger prevent_profile_verification_self_change before update on public.profiles
for each row execute function public.prevent_profile_verification_self_change();
create or replace function private.vyro_admin_manage_user_internal(p_target_user uuid,p_action text,p_permissions jsonb default null)
returns jsonb language plpgsql security definer set search_path = public, auth as $function$
declare v_actor_role text; v_actor_permissions jsonb; v_target_role text;
begin
 select role,admin_permissions into v_actor_role,v_actor_permissions from public.profiles where id=auth.uid();
 if auth.uid() is null or coalesce(v_actor_role,'') not in ('owner','admin') then raise exception 'دسترسی مدیریت ندارید.'; end if;
 select role into v_target_role from public.profiles where id=p_target_user for update;
 if v_target_role is null then raise exception 'کاربر پیدا نشد.'; end if;
 if v_target_role='owner' then raise exception 'هیچ مدیری نمی‌تواند مالک وایرو را تغییر دهد.'; end if;
 if v_actor_role<>'owner' and v_target_role='admin' then raise exception 'فقط مالک می‌تواند ادمین را مدیریت کند.'; end if;
 if v_actor_role='admin' then
  if not (coalesce(v_actor_permissions,'[]'::jsonb)?'users_view') then raise exception 'دسترسی مشاهدهٔ کاربران برای این ادمین فعال نیست.'; end if;
  if p_action in ('suspend','restore') and not (coalesce(v_actor_permissions,'[]'::jsonb)?'users_suspend') then raise exception 'دسترسی تعلیق کاربران برای این ادمین فعال نیست.'; end if;
  if p_action='delete' and not (coalesce(v_actor_permissions,'[]'::jsonb)?'users_delete') then raise exception 'دسترسی حذف کاربران برای این ادمین فعال نیست.'; end if;
  if p_action not in ('suspend','restore','delete') then raise exception 'این عملیات فقط در اختیار مالک وایرو است.'; end if;
 end if;
 if p_action in ('suspend','restore') then
  if p_action='suspend' then update public.profiles set account_status='suspended',updated_at=now() where id=p_target_user;
  else update public.profiles set account_status='active',updated_at=now() where id=p_target_user; end if;
 elsif p_action='delete' then delete from auth.sessions where user_id=p_target_user; delete from auth.users where id=p_target_user;
 elsif p_action='promote_admin' then
  if v_actor_role<>'owner' then raise exception 'فقط مالک می‌تواند ادمین تعیین کند.'; end if;
  update public.profiles set role='admin',account_status='active',admin_permissions=coalesce(p_permissions,'["users_view","users_suspend"]'::jsonb),updated_at=now() where id=p_target_user;
 elsif p_action='demote_admin' then
  if v_actor_role<>'owner' or v_target_role<>'admin' then raise exception 'فقط مالک می‌تواند دسترسی ادمین را بردارد.'; end if;
  update public.profiles set role='user',admin_permissions='[]'::jsonb,updated_at=now() where id=p_target_user;
 elsif p_action='set_permissions' then
  if v_actor_role<>'owner' or v_target_role<>'admin' then raise exception 'فقط مالک می‌تواند دسترسی‌های ادمین را تعیین کند.'; end if;
  if p_permissions is null or jsonb_typeof(p_permissions)<>'array' then raise exception 'فهرست دسترسی‌ها معتبر نیست.'; end if;
  if exists(select 1 from jsonb_array_elements_text(p_permissions) x where x not in ('users_view','users_suspend','users_delete')) then raise exception 'فهرست دسترسی‌ها شامل مقدار نامعتبر است.'; end if;
  update public.profiles set admin_permissions=p_permissions,updated_at=now() where id=p_target_user;
 elsif p_action in ('verify','unverify') then
  if v_actor_role<>'owner' then raise exception 'فقط مالک وایرو می‌تواند نشان تأیید را تغییر دهد.'; end if;
  update public.profiles set is_verified=(p_action='verify'),updated_at=now() where id=p_target_user;
 else raise exception 'عملیات پشتیبانی نمی‌شود.';
 end if;
 return jsonb_build_object('ok',true,'target_user',p_target_user,'action',p_action);
end;
$function$;
