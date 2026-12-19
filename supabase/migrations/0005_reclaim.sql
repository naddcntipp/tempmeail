-- Pemilik kotak masuk boleh kembali memakai alamat lamanya sendiri (bekas ganti alamat).
-- Orang lain tetap tidak bisa: alamat lama ditandai milik kotak yang melepasnya.
alter table temporary_mailboxes add column if not exists released_by uuid;

create or replace function rename_mailbox(p_id uuid, p_local text, p_domain uuid)
returns void language plpgsql security definer set search_path = public as $$
declare cur temporary_mailboxes%rowtype;
begin
  select * into cur from temporary_mailboxes where id = p_id and deleted_at is null for update;
  if not found then raise exception 'mailbox not found' using errcode = 'P0002'; end if;
  if cur.local_part = p_local and cur.domain_id = p_domain then return; end if;
  -- alamat lama milik sendiri: lepaskan tahanannya agar bisa dipakai lagi
  delete from temporary_mailboxes
   where domain_id = p_domain and local_part = p_local and deleted_at is not null and released_by = p_id;
  update temporary_mailboxes set local_part = p_local, domain_id = p_domain where id = p_id;
  insert into temporary_mailboxes (domain_id, local_part, expires_at, deleted_at, released_by)
  values (cur.domain_id, cur.local_part, null, now(), p_id);
end $$;
revoke all on function rename_mailbox(uuid, text, uuid) from public, anon, authenticated;
grant execute on function rename_mailbox(uuid, text, uuid) to service_role;
