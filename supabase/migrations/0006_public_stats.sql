-- Statistik publik: hanya angka agregat, tanpa data pribadi. Hanya service_role.
create or replace function public_stats() returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'mailboxes_created', (select count(*) from email_events where type = 'mailbox_created'),
    'emails_received',   (select count(*) from email_events where type = 'email_received'),
    'active_mailboxes',  (select count(*) from temporary_mailboxes
                           where deleted_at is null and (expires_at is null or expires_at > now())),
    'domains',           (select count(*) from domains where is_active),
    'mailboxes_24h',     (select count(*) from email_events where type = 'mailbox_created' and created_at > now() - interval '24 hours'),
    'emails_24h',        (select count(*) from email_events where type = 'email_received' and created_at > now() - interval '24 hours'),
    'daily', coalesce((select jsonb_agg(r order by r.day) from (
        select created_at::date as day,
               count(*) filter (where type = 'mailbox_created') as mailboxes,
               count(*) filter (where type = 'email_received') as emails
          from email_events where created_at > now() - interval '14 days' group by 1) r), '[]')
  )
$$;
revoke execute on function public_stats() from public, anon, authenticated;
grant execute on function public_stats() to service_role;

-- admin_stats: hitung inbox "tanpa batas waktu" sebagai aktif.
create or replace function admin_stats() returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'mailboxes_created', (select count(*) from email_events where type = 'mailbox_created'),
    'emails_received',   (select count(*) from email_events where type = 'email_received'),
    'active_mailboxes',  (select count(*) from temporary_mailboxes
                           where deleted_at is null and (expires_at is null or expires_at > now())),
    'domains',           (select count(*) from domains),
    'users',             (select count(*) from profiles),
    'daily', coalesce((select jsonb_agg(r order by r.day) from (
        select created_at::date as day,
               count(*) filter (where type = 'mailbox_created') as mailboxes,
               count(*) filter (where type = 'email_received') as emails
          from email_events where created_at > now() - interval '14 days' group by 1) r), '[]'),
    'monthly', coalesce((select jsonb_agg(r order by r.month) from (
        select to_char(date_trunc('month', created_at), 'YYYY-MM') as month,
               count(*) filter (where type = 'mailbox_created') as mailboxes,
               count(*) filter (where type = 'email_received') as emails
          from email_events where created_at > date_trunc('month', now()) - interval '5 months' group by 1) r), '[]'),
    'webhook_24h', coalesce((select jsonb_object_agg(outcome, n) from (
        select outcome, count(*) n from email_provider_logs
         where created_at > now() - interval '24 hours' group by 1) r), '{}')
  )
$$;
