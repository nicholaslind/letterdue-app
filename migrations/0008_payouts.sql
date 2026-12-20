create table if not exists payout_accounts (
  email text primary key,
  stripe_connect_id text not null,
  created_at timestamptz not null default now()
);
