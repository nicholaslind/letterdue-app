alter table studio_members add column if not exists hide_floor boolean not null default false;

create table if not exists studio_floor_hold (
  studio_id int not null references studio_accounts(id) on delete cascade,
  owner_email text not null,
  owner_name text not null default '',
  invoices_json text not null default '[]',
  shop_json text not null default '{}',
  primary key (studio_id, owner_email)
);
