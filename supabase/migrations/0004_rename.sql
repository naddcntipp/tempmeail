-- Ganti alamat (username/domain) tanpa mengubah kotak masuk: email, token, dan realtime_key tetap.
-- Alamat lama ditahan (tombstone) selama masa cooldown agar tidak bisa dibajak.
create or replace function rename_mailbox(p_id uuid, p_local text, p_domain uuid)
returns void language plpgsql security definer set search_path = public as $$
declare cur temporary_mailboxes%rowtype;
begin
  select * into cur from temporary_mailboxes where id = p_id and deleted_at is null for update;
  if not found then raise exception 'mailbox not found' using errcode = 'P0002'; end if;
  if cur.local_part = p_local and cur.domain_id = p_domain then return; end if;
  update temporary_mailboxes set local_part = p_local, domain_id = p_domain where id = p_id;
  insert into temporary_mailboxes (domain_id, local_part, expires_at, deleted_at)
  values (cur.domain_id, cur.local_part, null, now());
end $$;
revoke all on function rename_mailbox(uuid, text, uuid) from public, anon, authenticated;
grant execute on function rename_mailbox(uuid, text, uuid) to service_role;
