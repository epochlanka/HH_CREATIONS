-- Customer reviews. Customers send them from the website; they show once an admin approves them.
create table public.reviews (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null check (char_length(name) between 2 and 60),
  rating      int not null check (rating between 1 and 5),
  comment     text not null check (char_length(comment) between 5 and 600),
  product_id  text references public.products(id) on delete set null,
  approved    boolean not null default false
);
create index reviews_approved_idx on public.reviews (approved, created_at desc);
alter table public.reviews enable row level security;

create policy "visitors read approved reviews" on public.reviews
  for select to anon using (approved);
create policy "signed-in read reviews" on public.reviews
  for select to authenticated using (approved or (select public.is_admin()));
create policy "admins change reviews" on public.reviews
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins remove reviews" on public.reviews
  for delete to authenticated using ((select public.is_admin()));

alter publication supabase_realtime add table public.reviews;

create or replace function public.submit_review(p_name text, p_rating int, p_comment text, p_product text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name    text := btrim(coalesce(p_name, ''));
  v_comment text := btrim(coalesce(p_comment, ''));
  v_product text := nullif(btrim(coalesce(p_product, '')), '');
begin
  if char_length(v_name) not between 2 and 60 then raise exception 'Please add your name'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Please choose a star rating'; end if;
  if char_length(v_comment) < 5 then raise exception 'Please write a few words about your candles'; end if;
  if char_length(v_comment) > 600 then raise exception 'Please keep your review under 600 characters'; end if;
  if v_product is not null and not exists (select 1 from public.products where id = v_product and active) then
    v_product := null;
  end if;
  -- simple spam guard: cap reviews waiting for approval
  if (select count(*) from public.reviews where not approved and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'We are getting a lot of reviews right now. Please try again later.';
  end if;
  insert into public.reviews (name, rating, comment, product_id) values (v_name, p_rating, v_comment, v_product);
end;
$$;

revoke all on function public.submit_review(text, int, text, text) from public;
grant execute on function public.submit_review(text, int, text, text) to anon, authenticated;
