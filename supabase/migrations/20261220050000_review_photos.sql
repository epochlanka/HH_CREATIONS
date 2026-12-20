-- Reviews: customer photo and a "verified buyer" check against real orders.
alter table public.reviews
  add column photo_url text check (photo_url is null or char_length(photo_url) <= 300),
  add column verified  boolean not null default false,
  add column order_no  text;

-- Photo storage: visitors may upload one image (JPG/PNG/WebP, up to 3 MB) into review-photos/r/.
-- They cannot list, replace or delete files. Admins can delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "visitors upload review photos" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'review-photos'
              and name ~ '^r/[0-9a-f-]{36}\.(jpg|png|webp)$');
create policy "admins delete review photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'review-photos' and (select public.is_admin()));

drop function public.submit_review(text, int, text, text);

create or replace function public.submit_review(
  p_name text, p_rating int, p_comment text, p_product text default null,
  p_photo text default null, p_order text default null, p_phone text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name    text := btrim(coalesce(p_name, ''));
  v_comment text := btrim(coalesce(p_comment, ''));
  v_product text := nullif(btrim(coalesce(p_product, '')), '');
  v_photo   text := nullif(btrim(coalesce(p_photo, '')), '');
  v_order   text := upper(nullif(btrim(coalesce(p_order, '')), ''));
  v_phone   text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_verified boolean := false;
begin
  if char_length(v_name) not between 2 and 60 then raise exception 'Please add your name'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Please choose a star rating'; end if;
  if char_length(v_comment) < 10 then raise exception 'Please write a little more about your candles (at least 10 letters)'; end if;
  if char_length(v_comment) > 600 then raise exception 'Please keep your review under 600 characters'; end if;
  if v_product is not null and not exists (select 1 from public.products where id = v_product and active) then
    v_product := null;
  end if;
  if v_photo is not null and v_photo !~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/review-photos/r/[0-9a-f-]{36}\.(jpg|png|webp)$' then
    v_photo := null;
  end if;
  if (select count(*) from public.reviews where not approved and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'We are getting a lot of reviews right now. Please try again later.';
  end if;

  -- verified buyer: order number + the phone used on that order (last 9 digits)
  if v_order is not null then
    if v_order ~ '^\d+$' then v_order := 'ORD-' || lpad(v_order, 4, '0'); end if;
    if char_length(v_phone) < 9 then raise exception 'Add the phone number you ordered with, so we can confirm your order'; end if;
    select true into v_verified from public.orders
      where no = v_order and status <> 'cancelled'
        and right(regexp_replace(phone, '\D', '', 'g'), 9) = right(v_phone, 9);
    if not coalesce(v_verified, false) then
      raise exception 'We could not find order % with that phone number. Check both, or leave the order number empty.', v_order;
    end if;
    if exists (select 1 from public.reviews where order_no = v_order) then
      raise exception 'A review for order % has already been sent. Thank you!', v_order;
    end if;
  end if;

  insert into public.reviews (name, rating, comment, product_id, photo_url, verified, order_no)
  values (v_name, p_rating, v_comment, v_product, v_photo, coalesce(v_verified, false), case when v_verified then v_order end);

  return jsonb_build_object('verified', coalesce(v_verified, false));
end;
$$;

revoke all on function public.submit_review(text, int, text, text, text, text, text) from public;
grant execute on function public.submit_review(text, int, text, text, text, text, text) to anon, authenticated;

-- visitors don't need to see which order a review belongs to
revoke select on public.reviews from anon;
grant select (id, created_at, name, rating, comment, product_id, photo_url, verified, approved) on public.reviews to anon;
