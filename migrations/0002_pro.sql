create table if not exists pro_entitlements (
  email text primary key,
  stripe_session_id text,
  plan text,
  stripe_customer_id text,
  created_at timestamptz not null default now()
);
