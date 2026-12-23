# Hackathon pack

## The project

**Problem.** The signs that a student is struggling are usually on file before anyone acts. A few missed mornings sit in one system, a lower test score in another, late homework in a third. A teacher with five classes meets them one at a time. Families often hear last.

**Solution.** EDUVANCE AI keeps the whole school record in one place and reads it every time it changes. It tells teachers which students could use a conversation, shows the evidence, suggests a first step and checks whether it helped. Students get a study plan. Families get a clear view and a direct line to the teacher.

**For whom.** Secondary schools and small colleges, especially those that run on spreadsheets and paper. First users: class teachers. Buyers: principals and school groups.

**What is new**

1. **A score you can argue with.** Five published rules, each with its evidence. No black box.
2. **It closes the loop.** Support is recorded with the score at the start and at the end, so a school learns what works.
3. **It works without AI.** Every feature runs on rules when there is no key, no internet to the provider or no budget. Claude improves the words, never the decision.
4. **It protects students from the label.** Students see their next step, not a risk score.
5. **Study help in five languages.** English, Hindi, Bengali, Spanish and French.

**Social impact.** Earlier conversations, families included in their own language for study plans, and tools for schools that cannot afford an analyst. We have not measured outcomes yet and do not claim any.

**What we would measure in a pilot**

| Question | Measure |
| --- | --- |
| Is help earlier? | Days from first signal to first recorded conversation |
| Is the list right? | Share of suggested check-ins that teachers call useful |
| Does it miss students? | Students who needed help but were never listed |
| Is it fair? | Suggestion rates compared across groups, reviewed by the school |
| Does support help? | Attendance and results after support, against similar students |

**Scalability.** Server instances keep no state. Sessions are signed cookies, limits live in the database, files live in a bucket. Schools share one database and are separated in every query. The next steps for growth are a job queue for score updates, read replicas and an archive for old years. No load test has been run.

**Business model (proposal).** Free for one class. A yearly price for each student for the full school. A separate add-on for Claude, because its cost follows use. School groups pay for cross-school reports and support.

**Roadmap.** Next: pilot with one school, screen reader testing, email, Stripe webhook. Then: calibrate the score on past data with the school, full translation, offline registers on phones. Later: connections to national systems and other languages.

## Compared with a typical student management system

| | Typical system | EDUVANCE AI |
| --- | --- | --- |
| Main job | Store records | Notice change and act on it |
| Attendance | A percentage at the end of term | A signal within days, with the reason |
| Reports | Look back | Name the next step and a review date |
| AI | Often an add-on with no explanation | Rules in the open, model use labelled |
| Parents | A login to see marks | Children, fees, plans and teachers in one place |
| After support | Not tracked | Score before and after |

This compares with the general category, not a named product.

## Three-minute pitch

> **0:00** This is Maya. On the first test of term she averaged 78 percent. At mid-term, 70. On the last test, 62. She has missed a few mornings and some homework is late. Every one of those facts was in her school's system. Nobody saw them together.
>
> **0:25** Her teacher has five classes. The information is there. The time to put it together is not.
>
> **0:40** EDUVANCE AI does that part. When a teacher signs in, the first thing on the screen is not a menu. It is a short list of students who could use a conversation, and the reason for each one.
>
> **1:00** The reasons matter. We use five rules, printed on the page. Attendance fell this much, so it adds this many points. A teacher can check it, and can disagree. No language model ever sets that score.
>
> **1:25** Then we ask the question most dashboards skip. Did it help? A teacher picks a step, sets a review date, and the system compares the score before and after.
>
> **1:45** Maya never sees a risk label. She sees a plan for this week, built from her own results, in the language she studies in. Her mother sees both of her children, the fees and a button to write to the teacher.
>
> **2:05** Claude makes the explanations and the plans better. But a school with no AI budget still gets every feature, because each one has a rule-based version, and the screen always says which one answered.
>
> **2:25** This is a working product. Five roles, real database, 109 automated tests, and accessibility checks on every page they reach. What we do not have yet is proof in a school, and we will not pretend otherwise.
>
> **2:45** That is our ask: one school, one term. The goal is simple. Notice sooner. Help earlier.

## Five-minute demo

**Before you start.** Run `npm run build` and `npm run db:seed`, then `npm run demo -- --prod`. Open two browser windows, one normal and one private. Set the zoom so the back row can read it.

| Time | Do | Say |
| --- | --- | --- |
| 0:00 | Landing page. Drag the slider from week 6 to week 12 | "This is the real engine, running on an invented term. Watch the reasons change." |
| 0:40 | Open the demo, **Teacher** | "Daniel starts with who to talk to, not with a menu." |
| 1:00 | Open **Maya Fernandes** under Student success | "The score, the evidence and the rule behind each point. And what it cannot tell you." |
| 1:35 | **Draft talking points**, then **Use this** on a suggestion and start it | "The badge says rules or Claude. He sets a review date." |
| 2:10 | Open **Ingrid Solberg** and scroll to Support | "Here is one that finished. The score before and after. A good sign, not proof." |
| 2:30 | Attendance. Mark Maya absent, **Mark the rest present**, save | "Ten seconds, and her family knows." |
| 2:55 | Private window, **Parent**. Open notifications, then the dashboard | "Lucia sees both children and writes to the teacher from here." |
| 3:25 | Sign out, **Student**. Open the roadmap, then ask the assistant which topics to improve | "Maya sees next steps, never a score." |
| 4:00 | Switch the language to Hindi and choose a prompt | "Study help in five languages." |
| 4:20 | Sign out, **Institution administrator**, Institution insights | "Leaders see patterns by class, with evidence." |
| 4:45 | Settings, high contrast | "It should work for everyone. Notice sooner. Help earlier." |

**If something breaks.** With `.env` pointing at Neon, the demo needs internet. For an offline fallback, switch `DATABASE_URL` to the local database line kept in `.env`, empty `DIRECT_URL`, and run `npm run setup` beforehand. Restart with `npm run demo -- --prod`. If the data looks odd, run `npm run db:seed`. As a last resort, use the pictures in `public/product`.

## Questions judges may ask

**Is this really AI, or just rules?** Both, on purpose. The score is a rules engine because a teacher must be able to check it. Claude handles language: explanations, practice questions, drafts. Each answer shows which one wrote it.

**Why not machine learning for the prediction?** We have no real outcome data, and a model trained on invented data would look precise and mean nothing. With a pilot school's past records we can compare a trained model with the rules and switch only if it is better and still explainable.

**How accurate is it?** We do not know yet, and that is the honest answer. The weights are reasoned choices, not fitted ones. The pilot table above lists what we would measure, including the students it misses.

**Could it harm or label students?** We limit that risk. No action follows from a score automatically. Students do not see it. The words are "check in", not "at risk". Each page lists what records cannot show. A teacher decides.

**What about bias?** Gender, income, address and background are not inputs. Attendance and marks can still carry unfairness, for example when transport is poor. That is why the first suggestion is a conversation, and why a pilot should compare suggestion rates across groups.

**What reaches the AI provider?** Subjects, percentages, topics and dates. No names, ids or contact details, and a test checks it. A student could still type a name into the chat, and that text is sent.

**What if the AI is wrong or down?** Structured replies are checked against a schema. On any failure the rules answer instead. AI text never writes a grade or a record on its own.

**How do you keep schools apart?** Each query starts from a filter for the school and the role. Tests run a second school and try to cross over, with real ids. Row-level security also keeps the host's public data API closed.

**Is it GDPR or FERPA compliant?** Compliance belongs to a school's whole practice, so no software can claim it alone. We built the parts software can offer: least access, audit log, no names to the AI provider. The assessment, consent and contracts still have to be done.

**Do payments work?** The sandbox works from start to finish with receipts. Stripe test mode is coded but we have not run it with a key. Live keys are refused on purpose, and it needs a webhook first.

**Will it scale?** The design is stateless and indexed, and limits work across instances. We have not run a load test, so we give no number.

**How is this different from existing systems?** Many show charts. We give the reason, the next step and the result of that step, and we run without an AI budget.

**What was hardest?** Making the score explain itself. Every rule needed plain words, a threshold a teacher would accept, and a way to say "not enough data".

**What is not finished?** The list is in the README under Known limits. The main ones are live-service testing, full translation, email and a real pilot.
