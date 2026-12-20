alter table pro_entitlements add column if not exists status text not null default 'active';
alter table pro_entitlements add column if not exists stripe_subscription_id text;

alter table studio_accounts add column if not exists status text not null default 'active';

create table if not exists invoice_payments (
  stripe_session_id text primary key,
  invoice_id text not null,
  owner_email text not null,
  amount_cents integer not null,
  created_at timestamptz not null default now()
);

create index if not exists invoice_payments_owner on invoice_payments (owner_email);
