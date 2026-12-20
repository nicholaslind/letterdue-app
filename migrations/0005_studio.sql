create table if not exists studio_accounts (
  id serial primary key,
  owner_email text not null unique,
  stripe_session_id text,
  stripe_customer_id text,
  plan text,
  seats int not null default 5,
  created_at timestamptz not null default now()
);

create table if not exists studio_members (
  studio_id int not null references studio_accounts(id) on delete cascade,
  email text not null,
  role text not null default 'member',
  created_at timestamptz not null default now(),
  primary key (studio_id, email)
);

create unique index if not exists studio_members_email_idx on studio_members (email);
