-- Mini bubble, mini jar, mini Christmas and succulent tealight candles now on sale.
update public.settings
set products = products || '[{"name":"Mini bubble candle","price":250},{"name":"Mini jar candle","price":250},{"name":"Mini Christmas candle","price":450},{"name":"Succulent tealight candle","price":100}]'::jsonb,
    updated_at = now()
where id = 1 and not products @> '[{"name":"Mini bubble candle"}]'::jsonb;
