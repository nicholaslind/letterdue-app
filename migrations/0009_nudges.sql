create table if not exists nudge_log (
  owner_email text not null,
  invoice_id text not null,
  sent_on date not null,
  created_at timestamptz not null default now(),
  primary key (owner_email, invoice_id, sent_on)
);
