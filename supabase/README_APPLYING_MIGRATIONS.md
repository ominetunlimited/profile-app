# Applying the database migrations

Run SQL in **Supabase > SQL Editor > New query**. Always paste the **contents** of a file, never its path.

## Step 1: see what you already have
Open `CHECK_WHICH_MIGRATIONS_ARE_APPLIED.sql`, copy everything, paste, Run. It changes nothing and shows one row per migration:
`APPLIED`, `PARTLY APPLIED` or `NOT APPLIED`.

## Step 2: run what is missing
- **A few missing:** open each missing file in `supabase/migrations/` (GitHub: open the file, then the *Copy raw file* button) and run them **in number order**.
- **Many missing, or you would rather not think about it:** run `ALL_MIGRATIONS_0001_to_0032.sql` once. Every statement in every migration is written to be re-runnable, so it is safe on an empty database and on one that already has some or all of them.

## Step 3: check again
Run the Step 1 script again. All rows should say `APPLIED`.

Tested against PostgreSQL 16 with Supabase's `auth`, `storage`, `realtime` and `pg_net` stubbed: a clean install, three consecutive full re-runs, a database holding only 0001 to 0026, and a database missing a single middle migration all behave as described.

## After applying 0032: check for accounts created before the fix

Before 0032, a modified client could sign up as an already verified organisation, or under someone else's email.
Run both queries in the SQL Editor. Review every row of the first. The second should return nothing.

```sql
select legal_name, email, registry_level, created_at from public.accounts
where account_type = 'organisation' and registry_level in ('verified', 'recognized') order by created_at;

select a.id, a.email as account_email, u.email as sign_in_email from public.accounts a
join auth.users u on u.id = a.id where lower(a.email) <> lower(u.email);
```

## Database tests

`PGURL=<empty disposable database> supabase/tests/run.sh` applies every migration twice and runs the security tests.
Never point it at a real project.
