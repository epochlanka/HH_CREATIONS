-- Offers work per candle, like the price shown on each product card:
--  * a percent offer (on one candle or the whole shop) takes that percent off each matching line
--  * a rupee offer on one candle takes that many rupees off each unit
--  * a rupee offer on the whole order is taken off once
-- Each line gets its best offer; a whole-order rupee offer is used instead if it saves more.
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
  ln      jsonb;
  p       public.products%rowtype;
  o       public.offers%rowtype;
  v_qty   int;
  v_price numeric;
  i       int;
  n       int;
  d       numeric;
  best_d  numeric[] := '{}';
  best_t  text[] := '{}';
  flat_d  numeric := 0;
  flat_t  text;
  line_sum numeric := 0;
  v_disc  numeric := 0;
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
    best_d := best_d || 0::numeric;
    best_t := best_t || null::text;
  end loop;
  n := jsonb_array_length(v_lines);

  for o in
    select * from public.offers
    where active
      and (starts_on is null or starts_on <= current_date)
      and (ends_on is null or ends_on >= current_date)
      and (code is null or code = v_code)
  loop
    if v_sub < o.min_total then continue; end if;

    if o.kind = 'amount' and o.product_id is null then
      d := least(o.value, v_sub);
      if o.code is not null then v_code_ok := true; end if;
      if d > flat_d then flat_d := d; flat_t := o.title; end if;
      continue;
    end if;

    for i in 1..n loop
      ln := v_lines->(i - 1);
      if o.product_id is not null and o.product_id <> ln->>'product_id' then continue; end if;
      if o.code is not null then v_code_ok := true; end if;
      d := case o.kind
             when 'percent' then round((ln->>'amount')::numeric * o.value / 100)
             else least(o.value, (ln->>'price')::numeric) * (ln->>'qty')::int end;
      if d > best_d[i] then best_d[i] := d; best_t[i] := o.title; end if;
    end loop;
  end loop;

  for i in 1..n loop line_sum := line_sum + best_d[i]; end loop;

  if flat_d > line_sum then
    v_disc := flat_d;
    v_title := flat_t;
  elsif line_sum > 0 then
    v_disc := line_sum;
    select string_agg(distinct t, ' + ') into v_title from unnest(best_t) t where t is not null;
    for i in 1..n loop
      if best_d[i] > 0 then
        v_lines := jsonb_set(v_lines, array[(i - 1)::text, 'discount'], to_jsonb(best_d[i]));
      end if;
    end loop;
  end if;

  if v_tier = 0 then
    select delivery into v_del from public.settings where id = 1;
  end if;

  return jsonb_build_object(
    'lines', v_lines, 'units', v_units, 'tier', v_tier,
    'subtotal', v_sub, 'discount', v_disc, 'offer', v_title,
    'delivery', v_del, 'total', v_sub - v_disc + coalesce(v_del, 0),
    'code', v_code, 'code_ok', v_code_ok);
end;
$$;

revoke all on function public.order_quote(jsonb, text) from public;
grant execute on function public.order_quote(jsonb, text) to anon, authenticated;
