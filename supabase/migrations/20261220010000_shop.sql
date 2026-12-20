-- Shop: products (with photos), offers and customer orders.

-- ---------- products ----------
create table public.products (
  id          text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name        text not null check (char_length(name) between 1 and 120),
  description text not null default '' check (char_length(description) <= 400),
  price       numeric(12,2) not null check (price >= 0),
  bulk200     numeric(12,2) check (bulk200 >= 0),
  bulk500     numeric(12,2) check (bulk500 >= 0),
  image_url   text,
  image_pos   text not null default '50% 50%',
  tag         text check (char_length(tag) <= 30),
  active      boolean not null default true,
  sort        int not null default 0,
  created_at  timestamptz not null default now()
);
alter table public.products enable row level security;

create policy "public reads active products" on public.products
  for select to anon, authenticated
  using (active or (select public.is_admin()));
create policy "admins add products" on public.products
  for insert to authenticated with check ((select public.is_admin()));
create policy "admins change products" on public.products
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins remove products" on public.products
  for delete to authenticated using ((select public.is_admin()));

insert into public.products (id, name, description, price, bulk200, bulk500, image_url, image_pos, tag, sort) values
 ('peony',    'Peony flower candle',               'A layered peony bloom in wax. Lovely floating in a bowl of water.', 400, 360, 340, 'img/pl-peony.jpg',          '50% 50%', null, 10),
 ('potpeony', 'Cement pot + peony flower',         'A peony candle set in a ribbed cement pot. Made for lobbies and lounges.', 750, 675, 640, 'img/peony-cement-pots.jpg', '50% 50%', null, 20),
 ('pot',      'Cement pot candle',                 'A ribbed cement pot filled with candle wax. Simple and elegant.', 325, 290, 275, 'img/pl-cement-pot.jpg',     '50% 50%', null, 30),
 ('stea',     'Scented tealight candle (10-pack)', 'Ten scented tealights, perfect for spas and calm evenings.', 600, 540, 510, 'img/pl-tealights.jpg',      '50% 50%', null, 40),
 ('tea',      'Tealight candle (10-pack)',         'Ten tealights for events, prayers and weddings.', 500, 450, 425, 'img/tealights-colour.jpg',  '50% 60%', null, 50),
 ('glass',    'Scented mini glass candle',         'A scented candle in a small glass. Ideal for guest rooms.', 600, 540, 510, 'img/pl-mini-glass.jpg',     '50% 50%', null, 60),
 ('daisy',    'Daisy flower candle',               'Bright daisy candles in many colours. They float too.', 250, 225, 210, 'img/daisy-floating.jpg',    '50% 50%', null, 70),
 ('bubble',   'Mini bubble candle',                'A sweet stack of wax bubbles. Pretty on a shelf or desk.', 250, null, null, 'img/soon-bubble.jpg',   '50% 50%', 'New', 80),
 ('jar',      'Mini jar candle',                   'A little candle poured into a glass jar and tied with twine.', 250, null, null, 'img/soon-jar.jpg', '50% 50%', 'New', 90),
 ('xmas',     'Mini Christmas candle',             'Tree-shaped candles in festive colours for the season.', 450, null, null, 'img/soon-christmas.jpg', '50% 50%', 'New', 100),
 ('succ',     'Succulent tealight candle',         'Tealights shaped like little succulents. Great for favours.', 100, null, null, 'img/soon-succulent.jpg', '50% 50%', 'New', 110);

-- ---------- offers ----------
create table public.offers (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 1 and 120),
  description text not null default '' check (char_length(description) <= 300),
  code        text unique check (code is null or code ~ '^[A-Z0-9_-]{3,20}$'),
  kind        text not null check (kind in ('percent','amount')),
  value       numeric(12,2) not null check (value > 0),
  min_total   numeric(12,2) not null default 0 check (min_total >= 0),
  product_id  text references public.products(id) on delete cascade,
  active      boolean not null default true,
  starts_on   date,
  ends_on     date,
  created_at  timestamptz not null default now(),
  check (kind <> 'percent' or value <= 100)
);
alter table public.offers enable row level security;

-- the public sees running offers that need no code; codes stay private
create policy "public reads automatic offers" on public.offers
  for select to anon, authenticated
  using ((active and code is null
          and (starts_on is null or starts_on <= current_date)
          and (ends_on is null or ends_on >= current_date))
         or (select public.is_admin()));
create policy "admins add offers" on public.offers
  for insert to authenticated with check ((select public.is_admin()));
create policy "admins change offers" on public.offers
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins remove offers" on public.offers
  for delete to authenticated using ((select public.is_admin()));

-- ---------- orders ----------
create sequence public.order_no_seq;

create table public.orders (
  id          uuid primary key default gen_random_uuid(),
  no          text not null unique,
  created_at  timestamptz not null default now(),
  name        text not null,
  phone       text not null,
  addr        text not null,
  note        text,
  items       jsonb not null,
  units       int not null,
  subtotal    numeric(12,2) not null,
  discount    numeric(12,2) not null default 0,
  offer_title text,
  delivery    numeric(12,2),            -- null: delivery to be quoted (bulk orders)
  total       numeric(12,2) not null,
  status      text not null default 'new' check (status in ('new','confirmed','paid','delivered','cancelled')),
  invoice_id  text references public.invoices(id) on delete set null,
  admin_note  text
);
alter table public.orders enable row level security;
create policy "admins manage orders" on public.orders
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.orders from anon;

alter publication supabase_realtime add table public.orders;

-- ---------- pricing, used by the website basket and by place_order ----------
create or replace function public.order_quote(p_items jsonb, p_code text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_units int := 0;
  v_tier  int;
  v_sub   numeric := 0;
  v_lines jsonb := '[]'::jsonb;
  it      jsonb;
  p       public.products%rowtype;
  o       public.offers%rowtype;
  v_qty   int;
  v_price numeric;
  v_base  numeric;
  v_d     numeric;
  v_best  numeric := 0;
  v_title text;
  v_del   numeric;
  v_code  text := upper(nullif(btrim(coalesce(p_code, '')), ''));
  v_code_ok boolean := false;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'Your basket is empty';
  end if;

  for it in select value from jsonb_array_elements(p_items) loop
    v_qty := nullif(it->>'qty', '')::int;
    if v_qty is null or v_qty < 1 or v_qty > 5000 then
      raise exception 'Please check the quantities in your basket';
    end if;
    v_units := v_units + v_qty;
  end loop;

  v_tier := case when v_units >= 500 then 2 when v_units >= 200 then 1 else 0 end;

  for it in select value from jsonb_array_elements(p_items) loop
    select * into p from public.products where id = it->>'id' and active;
    if not found then
      raise exception 'A candle in your basket is no longer available';
    end if;
    v_qty := (it->>'qty')::int;
    v_price := case v_tier
                 when 2 then coalesce(p.bulk500, p.bulk200, p.price)
                 when 1 then coalesce(p.bulk200, p.price)
                 else p.price end;
    v_sub := v_sub + v_price * v_qty;
    v_lines := v_lines || jsonb_build_object('product_id', p.id, 'name', p.name,
                 'qty', v_qty, 'price', v_price, 'amount', v_price * v_qty);
  end loop;

  for o in
    select * from public.offers
    where active
      and (starts_on is null or starts_on <= current_date)
      and (ends_on is null or ends_on >= current_date)
      and (code is null or code = v_code)
  loop
    if v_sub < o.min_total then continue; end if;
    if o.product_id is null then
      v_base := v_sub;
    else
      select coalesce(sum((l->>'amount')::numeric), 0) into v_base
      from jsonb_array_elements(v_lines) l where l->>'product_id' = o.product_id;
    end if;
    if v_base <= 0 then continue; end if;
    if o.code is not null then v_code_ok := true; end if;
    v_d := case o.kind when 'percent' then round(v_base * o.value / 100) else least(o.value, v_base) end;
    if v_d > v_best then v_best := v_d; v_title := o.title; end if;
  end loop;

  if v_tier = 0 then
    select delivery into v_del from public.settings where id = 1;
  end if;

  return jsonb_build_object(
    'lines', v_lines, 'units', v_units, 'tier', v_tier,
    'subtotal', v_sub, 'discount', v_best, 'offer', v_title,
    'delivery', v_del, 'total', v_sub - v_best + coalesce(v_del, 0),
    'code', v_code, 'code_ok', v_code_ok);
end;
$$;

create or replace function public.place_order(
  p_name text, p_phone text, p_addr text, p_note text, p_items jsonb, p_code text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  q    jsonb;
  v_no text;
  v_name  text := btrim(coalesce(p_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_addr  text := btrim(coalesce(p_addr, ''));
  v_note  text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if char_length(v_name) not between 2 and 100 then raise exception 'Please add your name'; end if;
  if v_phone !~ '^[+0-9 ()-]{7,20}$' then raise exception 'Please add a valid phone number'; end if;
  if char_length(v_addr) not between 5 and 400 then raise exception 'Please add your delivery address'; end if;
  if char_length(coalesce(v_note, '')) > 500 then raise exception 'Your note is too long'; end if;

  if (select count(*) from public.orders
      where phone = v_phone and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'Too many orders from this number. Please message us on WhatsApp.';
  end if;

  q := public.order_quote(p_items, p_code);
  v_no := 'ORD-' || lpad(nextval('public.order_no_seq')::text, 4, '0');

  insert into public.orders (no, name, phone, addr, note, items, units, subtotal, discount,
                             offer_title, delivery, total)
  values (v_no, v_name, v_phone, v_addr, v_note, q->'lines', (q->>'units')::int,
          (q->>'subtotal')::numeric, (q->>'discount')::numeric, q->>'offer',
          (q->>'delivery')::numeric, (q->>'total')::numeric);

  return q || jsonb_build_object('no', v_no);
end;
$$;

revoke all on function public.order_quote(jsonb, text) from public;
revoke all on function public.place_order(text, text, text, text, jsonb, text) from public;
grant execute on function public.order_quote(jsonb, text) to anon, authenticated;
grant execute on function public.place_order(text, text, text, text, jsonb, text) to anon, authenticated;

-- ---------- product photos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "admins upload product images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and (select public.is_admin()));
create policy "admins replace product images" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and (select public.is_admin()));
create policy "admins delete product images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and (select public.is_admin()));
