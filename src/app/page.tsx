import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { SignalDemo } from "@/components/landing/signal-demo";
import { RoleTour } from "@/components/landing/tour";
import { Logo } from "@/components/logo";
import { LanguagePicker } from "@/components/preferences";
import { ButtonLink } from "@/components/ui/button";
import { LOCALE_NAMES, LOCALES } from "@/lib/i18n/config";
import { buildPlan } from "@/lib/planner";
import { assessSupport } from "@/lib/support-engine";
import { getLocale, getMessages } from "@/server/locale";

// The rules shown on this page are read from the engine, so the page cannot drift from the product.
const RULES = assessSupport({
  attendance: Array.from({ length: 30 }, (_, i) => ({ date: String(i), status: "PRESENT" as const })),
  exams: [{ name: "A", date: "1", average: 80, subjects: [] }, { name: "B", date: "2", average: 80, subjects: [] }],
  assignments: Array.from({ length: 6 }, () => ({ subject: "", topic: "", submitted: true, late: false, percent: null })),
}).factors.sort((a, b) => b.maxPoints - a.maxPoints);

const LIMITS = [
  ["It never decides.", "No grade, sanction or place changes because of a score. Educators choose what happens next."],
  ["It never hides its reasons.", "Each point links to a rule and a record that anyone on staff can check."],
  ["It never claims certainty.", "Every result shows how much data it had and what school records cannot see."],
  ["It never sends names to an AI provider.", "Requests carry results and topics, without names, ids or contact details."],
];

export default async function LandingPage() {
  const [locale, t] = await Promise.all([getLocale(), getMessages()]);
  const samples = LOCALES.map((l) => ({
    locale: l,
    task: buildPlan({ goal: "", hoursPerWeek: 2, weeks: 1, focus: [], carryOver: [], locale: l, weakTopics: [], subjects: [{ id: "m", name: { en: "Mathematics", hi: "गणित", bn: "গণিত", es: "Matemáticas", fr: "Mathématiques" }[l], percent: 55, change: -8, examInDays: 12 }] }).tasks[0],
  }));
  return (
    <>
      <div className="on-rail bg-rail text-white">
        <header className="mx-auto flex max-w-[78rem] items-center justify-between gap-3 px-4 py-5 sm:px-6">
          <Link href="/" aria-label="EDUVANCE AI, home"><Logo inverse /></Link>
          <div className="flex items-center gap-2">
            <LanguagePicker locale={locale} label={t.settings.language} inverse />
            <ButtonLink href="/login" variant="ghost" className="hidden text-white hover:bg-white/10 sm:inline-flex">{t.landing.signIn}</ButtonLink>
          </div>
        </header>
        <main className="mx-auto grid max-w-[78rem] items-center gap-10 px-4 pt-6 pb-16 sm:px-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] lg:gap-16 lg:pt-8 lg:pb-20">
          <div>
            <h1 className="text-[clamp(2.75rem,6.4vw,5rem)] leading-[0.98] tracking-[-0.03em]">{t.landing.heroTitle}</h1>
            <p className="mt-6 max-w-md text-lg text-rail-ink sm:text-xl">{t.landing.heroText}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/login" size="lg" className="bg-white text-[#101828] hover:bg-[#dfe8fb]">{t.landing.demo}</ButtonLink>
              <ButtonLink href="#how" size="lg" variant="ghost" className="border border-white/40 text-white hover:bg-white/10">{t.landing.how}</ButtonLink>
            </div>
          </div>
          <SignalDemo />
        </main>
      </div>

      <section id="how" className="mx-auto max-w-[78rem] scroll-mt-6 px-4 py-20 sm:px-6 lg:py-28">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1fr)] lg:gap-20">
          <div>
            <h2 className="text-4xl sm:text-5xl">Five rules. No black box.</h2>
            <p className="mt-4 text-lg text-muted">The score adds up to 100 and measures how much a check-in would help. It runs the same with or without an AI model.</p>
          </div>
          <dl className="divide-y divide-line border-y border-line">
            {RULES.map((r) => (
              <div key={r.key} className="grid grid-cols-[4rem_minmax(0,1fr)] items-baseline gap-4 py-4">
                <dt className="tabular font-display text-3xl font-semibold text-ai-ink">{r.maxPoints}<span className="sr-only"> points at most: {r.label}</span></dt>
                <dd><strong className="font-display text-lg" aria-hidden>{r.label}</strong><p className="text-muted">{r.rule}</p></dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="bg-surface py-20 lg:py-28">
        <div className="mx-auto max-w-[78rem] px-4 sm:px-6">
          <h2 className="mb-10 max-w-3xl text-4xl sm:text-5xl">One school record. A different first screen for each person.</h2>
          <RoleTour />
        </div>
      </section>

      <section className="mx-auto max-w-[78rem] px-4 py-20 sm:px-6 lg:py-28">
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <Image src="/product/success.png" alt="A completed support record with its outcome and the score before and after" width={1280} height={800} sizes="(min-width: 1024px) 600px, 100vw" className="w-full rounded-card border border-line shadow-card" />
          <div>
            <h2 className="text-4xl">Then find out if it worked.</h2>
            <p className="mt-4 text-lg text-muted">Record what you tried and set a review date. The page compares the score before and after, so support that does not help gets changed.</p>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-sunken py-20">
        <div className="mx-auto max-w-[78rem] px-4 sm:px-6">
          <h2 className="max-w-2xl text-4xl">Study plans in the language spoken at home.</h2>
          <ul className="mt-10 grid gap-x-10 gap-y-7 md:grid-cols-2 lg:grid-cols-3">
            {samples.map(({ locale: l, task }) => (
              <li key={l} lang={l}><p className="text-sm text-muted">{LOCALE_NAMES[l]}</p><p className="mt-1 font-display text-lg font-semibold">{task.title}</p><p className="mt-1">{task.detail}</p></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-[78rem] px-4 py-20 sm:px-6 lg:py-28">
        <h2 className="text-4xl sm:text-5xl">What it will not do</h2>
        <dl className="mt-10 grid gap-x-16 gap-y-8 md:grid-cols-2">
          {LIMITS.map(([title, text]) => <div key={title}><dt className="font-display text-xl font-semibold">{title}</dt><dd className="mt-1.5 max-w-md text-muted">{text}</dd></div>)}
        </dl>
      </section>

      <footer className="on-rail bg-rail text-white">
        <div className="mx-auto max-w-[78rem] px-4 py-16 sm:px-6">
          <h2 className="max-w-2xl text-3xl sm:text-4xl">{t.tagline}</h2>
          <ButtonLink href="/login" size="lg" className="mt-7 bg-white text-[#101828] hover:bg-[#dfe8fb]">{t.landing.demo}<ArrowRight aria-hidden /></ButtonLink>
          <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-6 text-sm text-rail-ink">
            <Logo inverse />
            <p>Every person and record in the demo is invented.</p>
            <nav aria-label="Footer" className="flex gap-5"><Link href="/login" className="hover:text-white hover:underline">{t.landing.signIn}</Link><Link href="/register" className="hover:text-white hover:underline">{t.auth.register}</Link></nav>
          </div>
        </div>
      </footer>
    </>
  );
}
