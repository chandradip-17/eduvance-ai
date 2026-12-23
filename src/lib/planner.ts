import type { Locale } from "./i18n/config";
import { addDays, formatDate, todayUtc } from "./utils";

/** Builds a week-by-week study plan from a learner's own results. Deterministic, so it works offline. */

export type PlannerSubject = { id: string; name: string; percent: number | null; change: number | null; examInDays: number | null };
export type PlannerInput = {
  goal: string;
  hoursPerWeek: number;
  weeks: number;
  focus: string[]; // subject ids the learner picked; empty means decide from results
  subjects: PlannerSubject[];
  weakTopics: { subject: string; topic: string }[];
  carryOver: { subjectId: string | null; title: string; detail: string; minutes: number }[];
  locale: Locale;
};
export type PlanTask = { week: number; position: number; subjectId: string | null; title: string; detail: string; minutes: number };
export type Plan = { rationale: string; tasks: PlanTask[] };

type Phase = "rebuild" | "practice" | "recall" | "timed";
type Words = {
  phases: Record<Phase, { title: (s: string) => string; detail: (topic: string) => string }>;
  core: string;
  rationale: (subjects: string, hours: number, weeks: number) => string;
  exam: (subject: string, date: string) => string;
  carried: (n: number) => string;
};

const WORDS: Record<Locale, Words> = {
  en: {
    phases: {
      rebuild: { title: (s) => `${s}: rebuild the basics`, detail: (t) => `Re-read your notes on ${t}. Close them, then write the key steps from memory and fix the gaps.` },
      practice: { title: (s) => `${s}: guided practice`, detail: (t) => `Solve five questions on ${t}. Check each answer before you start the next one.` },
      recall: { title: (s) => `${s}: recall check`, detail: (t) => `Without notes, explain ${t} out loud in two minutes. Look up only what you missed.` },
      timed: { title: (s) => `${s}: timed questions`, detail: (t) => `Work under exam timing on ${t}. Mark it, and list the marks you lost and why.` },
    },
    core: "the current unit",
    rationale: (s, h, w) => `Most time goes to ${s}, where your recent results leave the most room to grow. The plan uses ${h} hours a week for ${w} weeks and moves from rebuilding to timed practice.`,
    exam: (s, d) => `The next exam is ${s}, on ${d}.`,
    carried: (n) => `${n} unfinished tasks from your last plan come first.`,
  },
  hi: {
    phases: {
      rebuild: { title: (s) => `${s}: बुनियाद मज़बूत करें`, detail: (t) => `${t} के नोट्स दोबारा पढ़ें। फिर बिना देखे मुख्य चरण लिखें और कमियाँ सुधारें।` },
      practice: { title: (s) => `${s}: अभ्यास`, detail: (t) => `${t} पर पाँच प्रश्न हल करें। अगला शुरू करने से पहले हर उत्तर जाँचें।` },
      recall: { title: (s) => `${s}: याद करके देखें`, detail: (t) => `नोट्स के बिना ${t} को दो मिनट में बोलकर समझाएँ। केवल छूटी बातें देखें।` },
      timed: { title: (s) => `${s}: समय-सीमा में प्रश्न`, detail: (t) => `${t} पर परीक्षा के समय में काम करें। जाँचें और लिखें कि अंक कहाँ और क्यों कटे।` },
    },
    core: "मौजूदा इकाई",
    rationale: (s, h, w) => `सबसे ज़्यादा समय ${s} को दिया गया है, क्योंकि हाल के परिणामों में यहीं सुधार की सबसे अधिक गुंजाइश है। योजना ${w} सप्ताह तक हर सप्ताह ${h} घंटे की है।`,
    exam: (s, d) => `अगली परीक्षा ${s} की है: ${d}।`,
    carried: (n) => `पिछली योजना के ${n} अधूरे काम पहले रखे गए हैं।`,
  },
  bn: {
    phases: {
      rebuild: { title: (s) => `${s}: ভিত মজবুত করো`, detail: (t) => `${t} নিয়ে নোট আবার পড়ো। তারপর না দেখে মূল ধাপগুলো লেখো এবং ফাঁকগুলো ঠিক করো।` },
      practice: { title: (s) => `${s}: অনুশীলন`, detail: (t) => `${t} থেকে পাঁচটি প্রশ্ন সমাধান করো। পরেরটি শুরুর আগে প্রতিটি উত্তর মিলিয়ে নাও।` },
      recall: { title: (s) => `${s}: মনে করে দেখো`, detail: (t) => `নোট ছাড়া দুই মিনিটে ${t} মুখে বোঝাও। শুধু যা বাদ গেছে তা দেখো।` },
      timed: { title: (s) => `${s}: সময় ধরে প্রশ্ন`, detail: (t) => `পরীক্ষার সময় মেনে ${t} নিয়ে কাজ করো। মিলিয়ে দেখে লেখো কোথায় ও কেন নম্বর কমেছে।` },
    },
    core: "চলতি অধ্যায়",
    rationale: (s, h, w) => `সবচেয়ে বেশি সময় রাখা হয়েছে ${s}-এ, কারণ সাম্প্রতিক ফলে এখানেই উন্নতির সুযোগ বেশি। পরিকল্পনাটি ${w} সপ্তাহের, প্রতি সপ্তাহে ${h} ঘণ্টা।`,
    exam: (s, d) => `পরের পরীক্ষা ${s}: ${d}।`,
    carried: (n) => `আগের পরিকল্পনার ${n}টি অসমাপ্ত কাজ প্রথমে রাখা হয়েছে।`,
  },
  es: {
    phases: {
      rebuild: { title: (s) => `${s}: refuerza la base`, detail: (t) => `Relee tus apuntes sobre ${t}. Ciérralos, escribe los pasos clave de memoria y corrige lo que falte.` },
      practice: { title: (s) => `${s}: práctica guiada`, detail: (t) => `Resuelve cinco ejercicios sobre ${t}. Comprueba cada respuesta antes de pasar al siguiente.` },
      recall: { title: (s) => `${s}: repaso de memoria`, detail: (t) => `Sin apuntes, explica ${t} en voz alta en dos minutos. Consulta solo lo que olvidaste.` },
      timed: { title: (s) => `${s}: ejercicios con tiempo`, detail: (t) => `Trabaja ${t} con el tiempo del examen. Corrige y anota qué puntos perdiste y por qué.` },
    },
    core: "la unidad actual",
    rationale: (s, h, w) => `La mayor parte del tiempo va a ${s}, donde tus últimos resultados dejan más margen de mejora. El plan usa ${h} horas por semana durante ${w} semanas.`,
    exam: (s, d) => `El próximo examen es ${s}, el ${d}.`,
    carried: (n) => `Primero van ${n} tareas pendientes de tu plan anterior.`,
  },
  fr: {
    phases: {
      rebuild: { title: (s) => `${s} : revoir les bases`, detail: (t) => `Relis tes notes sur ${t}. Ferme-les, écris les étapes clés de mémoire, puis corrige les oublis.` },
      practice: { title: (s) => `${s} : exercices guidés`, detail: (t) => `Fais cinq exercices sur ${t}. Vérifie chaque réponse avant de passer à la suivante.` },
      recall: { title: (s) => `${s} : test de mémoire`, detail: (t) => `Sans notes, explique ${t} à voix haute en deux minutes. Ne vérifie que ce que tu as oublié.` },
      timed: { title: (s) => `${s} : exercices chronométrés`, detail: (t) => `Travaille ${t} dans le temps de l'examen. Corrige, puis note les points perdus et leur cause.` },
    },
    core: "l'unité en cours",
    rationale: (s, h, w) => `La plus grande part du temps va à ${s}, où tes derniers résultats laissent le plus de marge. Le plan compte ${h} heures par semaine pendant ${w} semaines.`,
    exam: (s, d) => `Le prochain examen est ${s}, le ${d}.`,
    carried: (n) => `${n} tâches non terminées de ton plan précédent passent en premier.`,
  },
};

/** Need = room to grow + recent fall + how close the exam is. A learner's own focus counts double. */
export function subjectNeed(s: PlannerSubject, focus: string[]): number {
  const room = (100 - (s.percent ?? 60)) / 100;
  const fall = Math.max(0, -(s.change ?? 0)) / 50;
  const soon = s.examInDays === null ? 0 : Math.max(0, (45 - s.examInDays) / 45) * 0.3;
  return (room + fall + soon) * (focus.includes(s.id) ? 2 : 1);
}

export function buildPlan(input: PlannerInput): Plan {
  const words = WORDS[input.locale];
  const ranked = input.subjects
    .map((s) => ({ ...s, need: subjectNeed(s, input.focus) }))
    .sort((a, b) => b.need - a.need);
  const tasks: PlanTask[] = [];
  const blocksPerWeek = Math.max(2, Math.round((input.hoursPerWeek * 60) / 45));
  const totalNeed = ranked.reduce((sum, s) => sum + s.need, 0) || 1;
  const uses = new Map<string, number>();
  const carry = input.carryOver.slice(0, blocksPerWeek);

  for (let week = 1; week <= input.weeks; week++) {
    let position = 0;
    if (week === 1) for (const c of carry) tasks.push({ week, position: position++, ...c });
    const progress = week / input.weeks;
    const phases: Phase[] = progress <= 0.34 ? ["rebuild", "practice"] : progress <= 0.7 ? ["practice", "recall"] : ["timed", "recall"];
    // Each block goes to the subject furthest behind its fair share, which spreads subjects through the week.
    while (position < blocksPerWeek && ranked.length > 0) {
      const next = ranked.reduce((best, s) => ((uses.get(s.id) ?? 0) + 1) / s.need < ((uses.get(best.id) ?? 0) + 1) / best.need ? s : best);
      const used = uses.get(next.id) ?? 0;
      uses.set(next.id, used + 1);
      const topics = input.weakTopics.filter((t) => t.subject === next.name);
      const topic = topics.length > 0 ? topics[used % topics.length].topic : words.core;
      const phase = phases[used % phases.length];
      tasks.push({
        week, position: position++, subjectId: next.id, minutes: 45,
        title: words.phases[phase].title(next.name), detail: words.phases[phase].detail(topic),
      });
    }
  }

  const leading = ranked.filter((s) => s.need / totalNeed >= 1 / ranked.length).slice(0, 2).map((s) => s.name);
  const top = new Intl.ListFormat(input.locale).format(leading.length > 0 ? leading : ranked.slice(0, 1).map((s) => s.name));
  const nextExam = ranked.filter((s) => s.examInDays !== null).sort((a, b) => (a.examInDays ?? 0) - (b.examInDays ?? 0))[0];
  const rationale = [
    words.rationale(top, input.hoursPerWeek, input.weeks),
    // The text is stored, so it names the date. "In 5 days" would be wrong tomorrow.
    nextExam ? words.exam(nextExam.name, formatDate(addDays(todayUtc(), nextExam.examInDays ?? 0), input.locale, { day: "numeric", month: "long", timeZone: "UTC" })) : "",
    carry.length > 0 ? words.carried(carry.length) : "",
  ].filter(Boolean).join(" ");
  return { rationale, tasks };
}
