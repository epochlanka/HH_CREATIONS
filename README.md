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
