# H&H Creations

Website and invoice admin for H&H Creations handmade candles.

- `index.html` – public shop website (orders go to WhatsApp)
- `admin.html` – admin login and invoice maker, data stored in Supabase
- `config.js` – Supabase URL and publishable (anon) key
- `supabase/migrations/` – database tables and security rules
- `img/` – product photos and logo

## Hosting

Served by GitHub Pages from the `main` branch root. No build step.

## Admin access

1. In Supabase, go to **Authentication → Users → Add user**, create the admin's login (email + password, auto-confirm).
2. The email must be listed in the `admins` table. To add another admin, run in the SQL editor:
   ```sql
   insert into public.admins (email) values ('someone@example.com');
   ```
3. Recommended: turn off **Allow new users to sign up** under Authentication → Sign In / Providers.

Website by Epoch IT, Matale.

## Admin panel (admin.html)

- **Dashboard**: new orders, this month's orders and sales, unpaid invoices, best sellers.
- **Orders**: every order placed on the website appears here live (with a sound). Change its status (New → Confirmed → Paid → Delivered, or Cancelled), message the customer on WhatsApp, add a private note, or turn the order into an invoice in one click.
- **Invoices**: make, save, download (PDF / image) and copy invoices; mark them paid.
- **Products**: add, edit, hide or delete candles, upload photos, and set retail, 200+ and 500+ prices. Changes show on the website straight away.
- **Offers**: percent or rupee discounts on the whole order or one candle, with an optional minimum order, dates and a code. Offers without a code are shown on the website and apply by themselves.
- **Reviews**: customers write reviews (stars, comment and an optional photo of their candles) on the website. Customers who add their order number and phone get a *Verified buyer* badge. Reviews appear on the site only after you approve them here.
- **Settings**: bank details, delivery fee and invoice number prefix.

Prices, bulk tiers and offers are recalculated in the database when an order is placed (`place_order`), so customers can't change prices in their browser.
