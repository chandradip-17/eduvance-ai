# Deployment: Vercel and Neon

The Neon database is set up and tested. The Vercel steps have not been run yet, so allow time for a rehearsal.

## 1. Neon

The project `eduvance-ai` (region `aws-us-east-2`) already has the tables and the demo school, and `.env` already points at it. To start over with another Neon project, open **Connect** in its dashboard and copy two strings into `.env`:

- **Connection pooling** on, for `DATABASE_URL`. The host contains `-pooler`. End it with `?sslmode=verify-full`.
- **Connection pooling** off, for `DIRECT_URL`. Only migrations use it.

Uploaded files are stored in the same database, so nothing else is needed. For heavy use, set the three `SUPABASE_` variables and new files go to a private Supabase bucket instead. Files already in the database keep working.

If your computer reports `P1001: Can't reach database server`, your internet provider's DNS may be refusing Neon's address. Set your Wi-Fi DNS to `1.1.1.1` or `8.8.8.8`. This does not affect Vercel.

## 2. Create the tables

Already done for the project above. For a new database, or after a new migration, run:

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
| `DATABASE_URL` | Same as in `.env`, the pooled string |
| `AUTH_SECRET` | A new random value, not the local one |
| `APP_URL` | `https://your-domain`, no trailing slash |
| `DEMO_MODE` | `true` for a public demo, `false` for a school |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET` | Optional file storage |
| `ANTHROPIC_API_KEY` | Optional |
| `STRIPE_SECRET_KEY` | Optional, `sk_test_` only |

3. The function region is already set next to the database, in `vercel.json` (`cle1`). Change it if the database moves.
4. Deploy. Settings added later only take effect after a redeploy. Then open `/api/health`. It returns `{"status":"ok"}` when the database answers.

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

Vercel can promote an earlier deployment at once. Database changes do not roll back with it, so create a Neon branch or snapshot before each migration.

## Before a real school uses it

Set `DEMO_MODE` to `false`, use `npm run admin:create` instead of the seed, add a Stripe webhook, add email, and complete the list at the end of [architecture.md](architecture.md).
