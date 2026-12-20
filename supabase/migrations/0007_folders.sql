-- Folder Spam dan bintang disimpan di server, jadi sama di semua perangkat.
alter table received_emails
  add column if not exists starred boolean not null default false,
  add column if not exists is_spam boolean not null default false,
  add column if not exists spam_reason text;
