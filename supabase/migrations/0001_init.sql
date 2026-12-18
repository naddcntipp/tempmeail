-- Skema inti Temp Mail. Semua akses data lewat server (service_role).
-- RLS aktif di semua tabel; tanpa policy berarti anon/authenticated ditolak.

create table roles (
  id smallint primary key,
  name text not null unique check (name in ('super_admin','admin','moderator','user'))
);
insert into roles values (1,'super_admin'),(2,'admin'),(3,'moderator'),(4,'user');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role_id smallint not null default 4 references roles(id),
  display_name text check (char_length(display_name) <= 80),
  suspended_at timestamptz,
  created_at timestamptz not null default now()
);

create table email_providers (
  id uuid primary key default gen_random_uuid(),
  kind text not null unique check (kind in ('cloudflare','mailgun','ses')),
  is_enabled boolean not null default true,
  created_at timestamptz not null default now()
);
insert into email_providers (kind) values ('cloudflare'),('mailgun');

create table domains (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name = lower(name) and name ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$'),
  parent_id uuid references domains(id) on delete cascade,
  provider_id uuid references email_providers(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','verified','failed')),
  is_active boolean not null default false,
  is_default boolean not null default false,
  verification_token text not null default replace(gen_random_uuid()::text,'-',''),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  check (not is_active or status = 'verified'),
  check (not is_default or is_active)
);
create unique index domains_one_default on domains (is_default) where is_default;

create table domain_dns_records (
  id uuid primary key default gen_random_uuid(),
  domain_id uuid not null references domains(id) on delete cascade,
  type text not null check (type in ('MX','TXT','CNAME')),
  purpose text not null check (purpose in ('ownership','mx','spf','dkim','dmarc')),
  host text not null,
  expected_value text not null,
  status text not null default 'unchecked' check (status in ('unchecked','ok','missing','mismatch')),
  checked_at timestamptz,
  unique (domain_id, type, host, expected_value)
);

create table temporary_mailboxes (
  id uuid primary key default gen_random_uuid(),
  domain_id uuid not null references domains(id) on delete cascade,
  local_part text not null check (local_part ~ '^[a-z0-9]([a-z0-9._-]{1,30})[a-z0-9]$'),
  owner_id uuid references profiles(id) on delete set null,
  realtime_key text not null unique default replace(gen_random_uuid()::text,'-',''),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  deleted_at timestamptz,
  unique (domain_id, local_part)
);
create index mailboxes_expiry on temporary_mailboxes (expires_at);
create index mailboxes_owner on temporary_mailboxes (owner_id) where owner_id is not null;

create table mailbox_access_tokens (
  token_hash text primary key check (char_length(token_hash) = 64),
  mailbox_id uuid not null references temporary_mailboxes(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index tokens_mailbox on mailbox_access_tokens (mailbox_id);

create table received_emails (
  id uuid primary key default gen_random_uuid(),
  mailbox_id uuid not null references temporary_mailboxes(id) on delete cascade,
  dedupe_key text not null,
  sender_address text not null,
  sender_name text,
  subject_enc text,
  preview_enc text,
  text_enc text,
  html_enc text,
  size_bytes integer not null check (size_bytes >= 0),
  read_at timestamptz,
  received_at timestamptz not null default now(),
  unique (mailbox_id, dedupe_key)
);
create index emails_inbox on received_emails (mailbox_id, received_at desc);
create index emails_received_at on received_emails (received_at);

create table email_attachments (
  id uuid primary key default gen_random_uuid(),
  email_id uuid not null references received_emails(id) on delete cascade,
  filename text not null,
  content_type text not null,
  size_bytes integer not null check (size_bytes >= 0),
  storage_path text not null unique
);
create index attachments_email on email_attachments (email_id);

-- Jalur file storage yang harus dihapus setelah baris lampiran hilang.
create table storage_deletions (
  storage_path text primary key,
  queued_at timestamptz not null default now()
);
create function queue_storage_deletion() returns trigger language plpgsql as $$
begin
  insert into storage_deletions (storage_path) values (old.storage_path) on conflict do nothing;
  return old;
end $$;
create trigger attachments_cleanup after delete on email_attachments
  for each row execute function queue_storage_deletion();

-- Statistik tetap ada walau email sudah dihapus.
create table email_events (
  id bigint generated always as identity primary key,
  type text not null check (type in ('mailbox_created','email_received','email_rejected')),
  domain_id uuid references domains(id) on delete set null,
  detail text,
  created_at timestamptz not null default now()
);
create index events_type_time on email_events (type, created_at);

create table email_provider_logs (
  id bigint generated always as identity primary key,
  provider text not null,
  outcome text not null,
  detail text,
  created_at timestamptz not null default now()
);
create index provider_logs_time on email_provider_logs (created_at);

create table abuse_reports (
  id uuid primary key default gen_random_uuid(),
  domain_id uuid references domains(id) on delete set null,
  address text not null,
  reason text not null check (char_length(reason) between 5 and 2000),
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now()
);

create table blocked_senders (
  pattern text primary key check (pattern = lower(pattern)),  -- alamat penuh atau domain
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (key, window_start)
);

create table admin_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references profiles(id) on delete set null,
  action text not null,
  target text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table system_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into system_settings (key, value) values
  ('mailbox_ttl_minutes','60'),
  ('mailbox_max_lifetime_minutes','1440'),
  ('allow_extend','true'),
  ('email_retention_hours','24'),
  ('address_reuse_cooldown_days','30'),
  ('max_emails_per_mailbox','100'),
  ('create_limit_per_hour','20'),
  ('attachments_enabled','false'),
  ('max_attachment_bytes','2097152'),
  ('maintenance_mode','false');

-- Fungsi -------------------------------------------------------------

create function hit_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n int;
begin
  insert into rate_limits (key, window_start) values (p_key, w)
  on conflict (key, window_start) do update set hits = rate_limits.hits + 1
  returning hits into n;
  return n <= p_limit;
end $$;

create function purge_expired() returns void
language plpgsql security definer set search_path = public as $$
declare
  retention int := (select (value #>> '{}')::int from system_settings where key = 'email_retention_hours');
  cooldown int := (select (value #>> '{}')::int from system_settings where key = 'address_reuse_cooldown_days');
begin
  delete from received_emails e using temporary_mailboxes m
   where e.mailbox_id = m.id
     and (m.expires_at < now() or m.deleted_at is not null
          or e.received_at < now() - make_interval(hours => retention));
  delete from mailbox_access_tokens t using temporary_mailboxes m
   where t.mailbox_id = m.id and (m.expires_at < now() or m.deleted_at is not null);
  -- Baris mailbox ditahan selama cooldown agar alamat tidak bisa direbut orang lain.
  delete from temporary_mailboxes
   where coalesce(deleted_at, expires_at) < now() - make_interval(days => cooldown);
  delete from rate_limits where window_start < now() - interval '1 day';
  delete from email_provider_logs where created_at < now() - interval '30 days';
end $$;

revoke execute on function hit_rate_limit(text,int,int) from public, anon, authenticated;
revoke execute on function purge_expired() from public, anon, authenticated;
grant execute on function hit_rate_limit(text,int,int) to service_role;
grant execute on function purge_expired() to service_role;

-- RLS ----------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['roles','profiles','email_providers','domains','domain_dns_records',
    'temporary_mailboxes','mailbox_access_tokens','received_emails','email_attachments',
    'storage_deletions','email_events','email_provider_logs','abuse_reports','blocked_senders',
    'rate_limits','admin_logs','system_settings']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
  end loop;
end $$;

grant select on profiles to authenticated;
create policy profile_self on profiles for select to authenticated using (id = auth.uid());
grant select on temporary_mailboxes to authenticated;
create policy mailbox_owner on temporary_mailboxes for select to authenticated using (owner_id = auth.uid());

create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

insert into storage.buckets (id, name, public) values ('attachments','attachments',false)
on conflict (id) do nothing;
