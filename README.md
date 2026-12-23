# EDUVANCE AI

**Empowering Every Student. Predicting Every Opportunity.**

A student management system that notices when a student's record starts to change, shows a teacher exactly why, and checks whether the help worked. It covers attendance, exams, fees, timetable, assignments, messaging and analytics for five roles, with a study assistant in five languages.

![Teacher dashboard](public/product/teacher.png)

Every person and record in this repository is invented.

## Run it

You need Node.js 22 or later. There is no database to install: setup starts a private PostgreSQL inside the project folder.

```powershell
npm install
```

```powershell
npm run setup
```

```powershell
npm run demo
```

Open http://localhost:3000 and choose **Open the demo**. For the faster production build, run `npm run build`, then `npm run demo -- --prod`.

Setup writes `.env` with a fresh session key, applies the migration and loads the demo school. Running it again resets the demo school and nothing else.

### Demo accounts

The sign-in page opens each role with one click while `DEMO_MODE="true"`. The same accounts also work with the shared password in [prisma/seed-password.ts](prisma/seed-password.ts).

| Role | Email | Who |
| --- | --- | --- |
| Super administrator | `super@eduvance.example` | Noor Rahman, runs the platform and cannot open student records |
| Institution administrator | `admin@northfield.example` | Amara Osei |
| Teacher | `teacher@northfield.example` | Daniel Whitmore, mathematics, leads Grade 10-A |
| Student | `student@northfield.example` | Maya Fernandes, results slipping |
| Parent or guardian | `parent@northfield.example` | Lucia Fernandes, two children |

The school has 5 teachers, 30 students, 10 guardians, 3 classes, 5 subjects, 2,700 attendance marks and 5 exams. Dates are relative to the day you seed, so run `npm run db:seed` on the morning of a demo.

## What it does

| Module | What works |
| --- | --- |
| Dashboards | A different first screen for each of the five roles, built from live queries |
| Students | Search, filter, sort, admission, CSV import with per-row errors, documents, guardians, enrolment history |
| Attendance | Daily and lesson registers, guardian notices, history, unusual-pattern detection, export |
| **Student success** | A 0 to 100 support score from five published rules, with evidence, confidence, limits, trend and outlook |
| **Early intervention** | Suggested steps for each signal, review dates, and the score before and after |
| Learning roadmap | A weekly plan from a student's own results, topics and exam dates that carries unfinished work over |
| AI assistant | Explanations, practice questions, study plans and lesson ideas in English, Hindi, Bengali, Spanish and French |
| Exams | Scheduling, marks entry, checks before publishing, grades, PDF report cards |
| Assignments | Create, attach, hand in, grade with feedback, late rules |
| Fees | Structures, billing, discounts, part payments, reminders, PDF receipts, reports |
| Timetable | Weekly view, clash detection for teacher, class and room, exam papers, calendar |
| Parent portal | Every linked child in one place, payments, messages to teachers |
| Communication | Conversations, announcements by audience, notifications with preferences |
| Analytics and insights | Class and subject comparison, hardest topics, printable reports, CSV export, rule-based findings for leaders |
| Portfolio | Projects, awards and certificates that teachers can verify |
| Scholarships | Each rule checked in the open. Demo awards are marked as fictional |
| Accessibility | Dark and high-contrast themes, four text sizes, keyboard use, a data table behind every chart |

## AI: what is a model and what is not

| Feature | Without a key | With `ANTHROPIC_API_KEY` |
| --- | --- | --- |
| Support score, insights, attendance patterns, scholarship checks | Rules | Rules. A language model never sets a score |
| Assistant | Rules, school records and an offline library | Claude, with rules as the fallback |
| Roadmap | Rules | Rules set the schedule, Claude improves the wording |
| Talking points and leadership brief | Rules | Claude, with rules as the fallback |

Every answer carries a badge that says which one wrote it. The default model is `claude-opus-5-6`, and `ANTHROPIC_MODEL` changes it. Opus 5.6 needs 30-day data retention on the Anthropic account. If the model declines a request, the API may retry it on another Claude model in the same call (`fallbacks: "default"` in [src/server/ai/provider.ts](src/server/ai/provider.ts)).

The app reads its key from the environment. For your own command-line use of the API:

```
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

## Environment

[.env.example](.env.example) documents every variable. Only `DATABASE_URL`, `AUTH_SECRET` and `APP_URL` are required.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL`, `DIRECT_URL` | PostgreSQL for the app, and for migrations |
| `AUTH_SECRET`, `APP_URL` | Session signing and the public address |
| `DEMO_MODE` | One-click demo sign-in. Set to `false` for real use |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Optional. Turns on Claude |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET` | Optional. Private file storage |
| `STRIPE_SECRET_KEY` | Optional. Test keys only, live keys are refused |

## Tests

The integration and browser suites always use a separate local test database, never the one in `.env`. Start it first with `npm run db:start` in another terminal.

| Suite | Command | Result on 23 December 2026 |
| --- | --- | --- |
| Types | `npm run typecheck` | No errors |
| Lint | `npm run lint` | No errors |
| Unit | `npm run test:unit` | 52 of 52 |
| Integration, real PostgreSQL | `npm run test:integration` | 38 of 38 |
| Known vulnerabilities | `npm audit` | 0 found |
| Browser, production build | `npm run build`, then `npm run test:e2e` | 19 of 19 |

The browser suite follows every link for every role: 320 page visits. It fails on script errors, broken text, WCAG 2.1 A and AA violations found by axe, or sideways scrolling at 375 px. It also runs nine workflows from start to finish and repeats the accessibility checks in dark, high contrast and the largest text size. Integration tests run a second school to prove the two cannot see each other. Tests use a separate database, `eduvance_test`. The database must be running: `npm run db:start` in another terminal.

Automated accessibility checks find only part of all problems. Nobody has tested this with a screen reader yet.

## Known limits

- **Not tested with live services.** Claude, Stripe and Supabase Storage are coded but were never called, because no keys were available. The database runs on Neon. Nothing has been deployed.
- **The support score is not validated.** Its weights are reasoned choices. A school should compare them with its own past data before relying on them.
- **Stripe confirms on return only.** A parent who pays and closes the tab before returning is not recorded. Add a webhook before real use.
- **Translation covers part of the interface.** Navigation, sign-in, landing page, assistant and roadmap are in five languages. Other pages are in English, and so is the offline library.
- **Times use the server's time zone,** not each school's.
- **PDFs use Latin fonts.** Names in other scripts print as question marks.
- **No email.** Notifications stay in the app, and there is no password reset by email.

## More

- [Architecture, database and security](docs/architecture.md)
- [Deployment to Vercel and Neon](docs/deployment.md)
- [Hackathon pack: pitch, demo script, judge questions](docs/hackathon.md)
