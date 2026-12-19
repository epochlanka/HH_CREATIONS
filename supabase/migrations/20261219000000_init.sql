-- H&H Creations: invoices and settings for the admin page.
-- Only emails listed in public.admins can read or change anything.

create table public.admins (
  email text primary key
);

create table public.invoices (
  id        text primary key,
  no        text not null unique,
  date      date not null default current_date,
  name      text not null,
  phone     text,
  addr      text,
  items     jsonb not null default '[]'::jsonb,
  delivery  numeric(12,2) not null default 0,
  discount  numeric(12,2) not null default 0,
  status    text not null default 'unpaid' check (status in ('paid','unpaid')),
  note      text,
  total     numeric(12,2) not null default 0,
  saved_at  timestamptz not null default now()
);

create table public.settings (
  id         int primary key default 1 check (id = 1),
  prefix     text not null default 'HH-',
  delivery   numeric(12,2) not null default 500,
  products   jsonb not null default '[]'::jsonb,
  bank       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

alter table public.admins   enable row level security;
alter table public.invoices enable row level security;
alter table public.settings enable row level security;

-- admins: no policies, so nobody reads it through the API (is_admin() reads it as definer).

create policy "admins manage invoices" on public.invoices
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "admins manage settings" on public.settings
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

revoke all on public.admins, public.invoices, public.settings from anon;

-- starting settings (same as the invoice maker's defaults)
insert into public.settings (id, prefix, delivery, products, bank) values (
  1, 'HH-', 500,
  '[{"name":"Scented tealight candle (10-pack)","price":600},
    {"name":"Tealight candle (10-pack)","price":500},
    {"name":"Peony flower candle","price":400},
    {"name":"Cement pot candle","price":325},
    {"name":"Cement pot + peony flower","price":750},
    {"name":"Scented mini glass candle","price":600},
    {"name":"Daisy flower candle","price":250}]'::jsonb,
  '{"bank":"Seylan Bank","acc":"038012546989120","branch":"Matale Branch","holder":"M D F HISHMA"}'::jsonb
);

-- the business email is the first admin; add more with:
--   insert into public.admins (email) values ('someone@example.com');
insert into public.admins (email) values ('hhcreations1117@gmail.com');
