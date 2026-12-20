create table if not exists email_log (
  id serial primary key,
  email text not null,
  kind text not null,
  subject text,
  sent boolean not null default false,
  error text,
  created_at timestamptz not null default now()
);
