begin;

create schema if not exists schedsnap_app;
revoke all on schema schedsnap_app from public, anon, authenticated;

create table if not exists schedsnap_app.design_likes (
  design_id text not null,
  visitor_id text not null,
  created_at timestamptz not null default now(),
  primary key (design_id, visitor_id)
);
create index if not exists design_likes_visitor_idx
  on schedsnap_app.design_likes (visitor_id);

create table if not exists schedsnap_app.design_downloads (
  design_id text not null,
  device text not null default '' check (device in ('', 'mobile', 'tablet', 'laptop')),
  count bigint not null default 0 check (count >= 0),
  updated_at timestamptz not null default now(),
  primary key (design_id, device)
);

create table if not exists schedsnap_app.feedback_entries (
  id text primary key,
  payload jsonb not null,
  status text not null default 'open' check (status in ('open', 'resolved', 'archived', 'trash')),
  starred boolean not null default false,
  read boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists feedback_entries_created_idx
  on schedsnap_app.feedback_entries (created_at desc, id desc);

create table if not exists schedsnap_app.rate_limits (
  scope text not null check (scope in ('import', 'feedback', 'like_rate')),
  bucket bigint not null,
  identity text not null,
  count integer not null default 0 check (count >= 0),
  expires_at timestamptz not null,
  primary key (scope, bucket, identity)
);
create index if not exists rate_limits_expires_idx
  on schedsnap_app.rate_limits (expires_at);

alter table schedsnap_app.design_likes enable row level security;
alter table schedsnap_app.design_downloads enable row level security;
alter table schedsnap_app.feedback_entries enable row level security;
alter table schedsnap_app.rate_limits enable row level security;
revoke all on all tables in schema schedsnap_app from public, anon, authenticated;

commit;
