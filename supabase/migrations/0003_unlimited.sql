-- Mailbox boleh tanpa kedaluwarsa (expires_at null) dan retensi 0 = simpan selamanya.
alter table temporary_mailboxes alter column expires_at drop not null;

create or replace function purge_expired() returns void
language plpgsql security definer set search_path = public as $$
declare
  retention int := (select (value #>> '{}')::int from system_settings where key = 'email_retention_hours');
  cooldown int := (select (value #>> '{}')::int from system_settings where key = 'address_reuse_cooldown_days');
begin
  delete from received_emails e using temporary_mailboxes m
   where e.mailbox_id = m.id
     and (coalesce(m.expires_at < now(), false) or m.deleted_at is not null
          or (retention > 0 and e.received_at < now() - make_interval(hours => retention)));
  delete from mailbox_access_tokens t using temporary_mailboxes m
   where t.mailbox_id = m.id and (coalesce(m.expires_at < now(), false) or m.deleted_at is not null);
  delete from temporary_mailboxes
   where coalesce(deleted_at, expires_at) < now() - make_interval(days => cooldown);
  delete from rate_limits where window_start < now() - interval '1 day';
  delete from email_provider_logs where created_at < now() - interval '30 days';
end $$;

-- Default baru: tanpa batas waktu. Bisa diubah lagi di admin > Pengaturan.
insert into system_settings (key, value) values
  ('mailbox_ttl_minutes', '0'),
  ('email_retention_hours', '0')
on conflict (key) do update set value = excluded.value, updated_at = now();
