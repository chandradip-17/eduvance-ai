# Deployment: Vercel and Supabase

These steps have not been run against live accounts. The production build and the migration were tested locally. Allow time for a rehearsal.

## 1. Supabase

1. Create a project in the region closest to the school.
2. Under **Connect**, copy two connection strings:
   - transaction pooler, port 6543, for `DATABASE_URL`
   - session pooler or direct, port 5432, for `DIRECT_URL`
3. Under **Storage**, create a bucket named `eduvance-files`. Leave **Public bucket** off.
4. Copy the project URL and the service role key. The key bypasses every rule, so it belongs only in server settings.

## 2. Create the tables

Put both connection strings in your local `.env`, then run:

```powershell
npm run db:migrate
```

Then choose one of these. For a real school, create the first super administrator. The command prints a random password once:

```powershell
npm run admin:create -- you@school.org "Your Name"
```

For a demo, load the demo school instead:

```powershell
npm run db:seed
```

Seeding deletes and recreates the school with the code `NORTHFIELD` and the demo super administrator, and clears rate limits. It leaves other schools alone. The demo password is public, so never seed a database that holds real people.

## 3. Vercel

1. Push the repository to GitHub and import it in Vercel. The build command is already `npm run build`.
2. Add these variables for Production:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Pooled string, port 6543 |
| `DIRECT_URL` | Port 5432 |
| `AUTH_SECRET` | A new random value, not the local one |
| `APP_URL` | `https://your-domain`, no trailing slash |
| `DEMO_MODE` | `true` for a public demo, `false` for a school |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET` | From step 1. Without them uploads are lost |
| `ANTHROPIC_API_KEY` | Optional |
| `STRIPE_SECRET_KEY` | Optional, `sk_test_` only |

3. Choose the function region next to the database.
4. Deploy, then open `/api/health`. It returns `{"status":"ok"}` when the database answers.

Create a session key with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

## 4. Check it

- Sign in as each role.
- Upload a file as a student and open it as the teacher.
- Download a report card and a receipt.
- Ask the assistant a question and read the badge. It names Claude when the key works.
- Set a spending limit in the Claude Console before you share a public link.

## Going back

Vercel can promote an earlier deployment at once. Database changes do not roll back with it, so take a Supabase backup before each migration.

## Before a real school uses it

Set `DEMO_MODE` to `false`, use `npm run admin:create` instead of the seed, add a Stripe webhook, add email, and complete the list at the end of [architecture.md](architecture.md).
