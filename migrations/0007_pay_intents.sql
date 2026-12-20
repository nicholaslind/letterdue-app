create table if not exists pay_intents (
  stripe_session_id text primary key,
  invoice_id text not null,
  owner_email text not null,
  amount_cents integer not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create index if not exists pay_intents_owner on pay_intents (owner_email);
