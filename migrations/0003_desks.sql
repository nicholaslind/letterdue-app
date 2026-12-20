create table if not exists desks (
  email text primary key,
  json text not null,
  updated_at timestamptz not null default now()
);
