-- Visitors (anon) can't run is_admin(), so give them policies that don't call it.
drop policy "public reads active products" on public.products;
create policy "visitors read active products" on public.products
  for select to anon using (active);
create policy "signed-in read products" on public.products
  for select to authenticated using (active or (select public.is_admin()));

drop policy "public reads automatic offers" on public.offers;
create policy "visitors read automatic offers" on public.offers
  for select to anon
  using (active and code is null
         and (starts_on is null or starts_on <= current_date)
         and (ends_on is null or ends_on >= current_date));
create policy "signed-in read offers" on public.offers
  for select to authenticated
  using ((active and code is null
          and (starts_on is null or starts_on <= current_date)
          and (ends_on is null or ends_on >= current_date))
         or (select public.is_admin()));
