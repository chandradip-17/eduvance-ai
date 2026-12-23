# Architecture

One Next.js 16 application, one PostgreSQL database. Pages are server components that query the database directly. Changes go through server actions. The browser never receives a key or an unfiltered record.

```mermaid
flowchart LR
  B[Browser] -->|pages and actions| N[Next.js on Vercel or Node]
  N --> G[Guard: session, permission, rate limit, validation]
  G --> S[Row scope by school and role]
  S --> P[(PostgreSQL)]
  G --> R[Rules engine]
  R --> P
  N -.->|optional, no names| C[Claude API]
  N -.->|optional| F[(Private file bucket)]
  N -.->|optional, test mode| T[Stripe]
```

## Where things are

| Path | Holds |
| --- | --- |
| `src/app` | Pages, and route handlers for files, PDFs, CSV, chat and the read-only `/api/v1` |
| `src/actions` | Every change a user can make |
| `src/server` | Session, scoping, payments, storage, audit. Never sent to the browser |
| `src/lib` | Pure logic: support engine, planner, clash detection, grading, scholarship rules |
| `src/lib/ai`, `src/server/ai` | Offline answers and insights, and the only file that calls Claude |
| `prisma` | Schema, migration, demo data |
| `tests` | Unit, integration, browser |

## How a change is made

Every action is built with `memberAction` in `src/server/action.ts`. In this order it:

1. reads the session and loads the person from the database, so a suspension takes effect at once
2. checks the permission in `src/lib/permissions.ts`
3. counts the request against a limit stored in PostgreSQL, which works across server instances
4. validates the input with Zod and returns field-level messages
5. runs the handler, whose queries start from a scope in `src/server/scope.ts`
6. returns a safe message. Unexpected errors are logged and never shown

## The support engine

`src/lib/support-engine.ts` is about 270 lines with no dependencies.

| Signal | Points | Rule |
| --- | --- | --- |
| Attendance level | 25 | 0 at 95% or above, 25 at 70% or below, last 30 school days |
| Latest results | 25 | 0 at 75% or above, 25 at 40% or below |
| Change in results | 20 | Latest exam against earlier ones. A 15-point fall scores 20, falls of 2 or less score 0 |
| Attendance change | 15 | Last 10 days against the 20 before. A 25-point fall scores 15, falls of 3 or less score 0 |
| Coursework | 15 | Missing counts once, late counts half, last 8 assignments. 60% affected scores 15 |

- **Levels.** 0 to 19 on track, 20 to 39 keep watching, 40 to 59 check in, 60 and above check in first.
- **Missing data.** A signal without enough data is left out and the score is rescaled, so a new student is not penalised for a short record.
- **Confidence** measures how much record there is: 40% attendance, 40% exams, 20% coursework.
- **Outlook** is a straight line through at least three exam averages, shown as a range at least 12 points wide.
- **Never an input:** gender, address, income, nationality, language or any other personal trait.
- **Never automatic:** no grade, sanction, message or placement follows from a score. Students do not see it. They see their roadmap.

## Claude

- One file, `src/server/ai/provider.ts`, calls the API. Structured features validate replies against a Zod schema.
- The context sent holds subjects, percentages, topics and dates. It has no names, ids or contact details, and a test checks this. Text that a person types into the chat is sent as typed.
- A missing key, refusal, timeout or invalid reply falls back to the rules engine.
- Each call is logged with its provider, tokens and duration.

## Database

43 tables. The full definition is in [prisma/schema.prisma](../prisma/schema.prisma).

```mermaid
erDiagram
  Institution ||--o{ User : has
  Institution ||--o{ Student : enrols
  User ||--o| Teacher : is
  User ||--o| Student : is
  User ||--o| Guardian : is
  Student }o--o{ Guardian : "StudentGuardian"
  Course ||--o{ Class : offers
  Class ||--o{ Student : contains
  Class ||--o{ ClassSubject : studies
  Subject ||--o{ ClassSubject : "taught as"
  Teacher ||--o{ ClassSubject : teaches
  Student ||--o{ Attendance : has
  Examination ||--o{ ExamPaper : contains
  ClassSubject ||--o{ ExamPaper : examines
  ExamPaper ||--o{ Result : records
  Student ||--o{ Result : earns
  ClassSubject ||--o{ Assignment : sets
  Assignment ||--o{ Submission : receives
  FeeStructure ||--o{ Fee : bills
  Fee ||--o{ Payment : "paid by"
  Student ||--o{ SupportSnapshot : "scored weekly"
  Student ||--o{ InterventionRecord : supported
  Student ||--o{ LearningPlan : follows
  Conversation ||--o{ Message : holds
```

The remaining tables cover enrolment history, timetable, calendar, files, scholarships, portfolio, announcements, notifications, AI history, audit log and rate limits.

- **Tenant isolation.** School records carry an `institutionId`, directly or through their parent, and every query starts from a scope.
- **Uniqueness in the database.** One attendance mark for each student, day and session. One result for each student and paper. One payment for each provider reference.
- **Races.** Payments and student numbers are issued under a lock. Tests fire them in parallel.
- **Row-level security** is on for all tables with no policies. On hosts that offer a public data API, such as Neon and Supabase, this keeps it closed. The app connects as the table owner, which RLS does not restrict, so the app's own scoping is what separates schools.

## Security

| Risk | Control |
| --- | --- |
| Reading another person's data | Permission check plus row scope on the server. Out-of-scope ids return 404 |
| Stolen passwords | bcrypt, rate-limited sign-in, the same message for every failure, sign-out everywhere on password change |
| Injection | Prisma parameterises queries. React escapes output. Markdown shows no raw HTML or images |
| Cross-site scripting | Content Security Policy with a fresh nonce on each request |
| Cross-site requests | Same-site cookies and the framework's origin check on actions |
| Harmful uploads | Type read from content, 4 MB limit, random names, private storage, access check on each download |
| Spreadsheet formulas in exports | Cells that start a formula are neutralised |
| Card data | Never handled. Stripe hosts the form, and live keys are refused |
| Quiet misuse | Audit log for sign-ins, record changes, marks, payments and exports |

Before real student data is used, a school also needs a data-protection assessment, consent and retention rules, a processing agreement with each provider, backups that have been restored in a test, and an independent security review.
