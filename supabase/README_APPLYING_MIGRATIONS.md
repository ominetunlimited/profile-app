# Applying the database migrations

Run SQL in **Supabase > SQL Editor > New query**. Always paste the **contents** of a file, never its path.

## Step 1: see what you already have
Open `CHECK_WHICH_MIGRATIONS_ARE_APPLIED.sql`, copy everything, paste, Run. It changes nothing and shows one row per migration:
`APPLIED`, `PARTLY APPLIED` or `NOT APPLIED`.

## Step 2: run what is missing
- **A few missing:** open each missing file in `supabase/migrations/` (GitHub: open the file, then the *Copy raw file* button) and run them **in number order**.
- **Many missing, or you would rather not think about it:** run `ALL_MIGRATIONS_0001_to_0029.sql` once. Every statement in every migration is written to be re-runnable, so it is safe on an empty database and on one that already has some or all of them.

## Step 3: check again
Run the Step 1 script again. All rows should say `APPLIED`.

Tested against PostgreSQL 16 with Supabase's `auth`, `storage`, `realtime` and `pg_net` stubbed: a clean install, three consecutive full re-runs, a database holding only 0001 to 0026, and a database missing a single middle migration all behave as described.
