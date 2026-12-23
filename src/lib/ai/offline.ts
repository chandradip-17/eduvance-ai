import type { Locale } from "../i18n/config";
import { CONCEPTS, findConcept, type Concept, type QA } from "./knowledge";

/**
 * The rule-based assistant. It answers from the learner's or class's own records, a curated
 * library and an extractive summarizer. When it does not know something, it says so.
 */

export type AssistantContext = {
  exams: { exam: string; subject: string; className: string; inDays: number }[];
} & (
  | {
      audience: "student";
      student: {
        latestAverage: number | null; attendanceRate: number | null;
        weakSubjects: { name: string; percent: number; change: number | null }[];
        weakTopics: { subject: string; topic: string; percent: number }[];
        openAssignments: { title: string; subject: string; inDays: number }[];
      };
    }
  | {
      audience: "educator";
      classes: {
        name: string; students: number; attendance: number | null; average: number | null; averageChange: number | null; checkIns: number;
        subjects: { subject: string; average: number; change: number | null }[];
      }[];
      topics: { topic: string; subject: string; className: string; percent: number }[];
    }
);

export const INTENTS = ["explain", "plan", "practice", "summarize", "exam", "weak", "lesson", "quiz", "assignment", "classes", "interventions"] as const;
export type Intent = (typeof INTENTS)[number];

const PATTERNS: [Intent, RegExp][] = [
  ["summarize", /summar|resum|résum|सारांश|সারাংশ|সংক্ষেপ/i],
  ["lesson", /lesson plan|plan de clase|plan de cours|पाठ योजना|পাঠ পরিকল্পনা/i],
  ["quiz", /\bquiz|cuestionario|क्विज़?|কুইজ/i],
  ["assignment", /assignment question|homework|tarea|devoir|गृहकार्य|असाइनमेंट|বাড়ির কাজ|অ্যাসাইনমেন্ট/i],
  ["interventions", /interven|support strateg|which students|who needs|estrategias? de apoyo|stratégies? de soutien|हस्तक्षेप|सहायता के|হস্তক্ষেপ|সহায়তা/i],
  ["classes", /class(room)? (performance|average|result|doing)|analy[sz]e|how (is|are) my class|rendimiento|performance de|mis clases|mes classes|कक्षा का प्रदर्शन|मेरी कक्षा|শ্রেণির ফল|আমার ক্লাস/i],
  ["plan", /study plan|plan my (week|study)|schedule|plan de estudio|plan d'étude|plan de révision|अध्ययन योजना|পড়ার পরিকল্পনা/i],
  ["practice", /practi[cs]e|questions? (on|about)|test me|ejercicios|exercices|अभ्यास|অনুশীলন/i],
  ["weak", /weak|struggl|improve|where am i|débil|faible|points à|mejorar|améliorer|कमज़?ोर|सुधार|দুর্বল|ঠিক কর/i],
  ["exam", /\bexam(s|en|ens|ination|inations)?\b|test (is|next|coming)|prepare|परीक्षा|পরীক্ষা/i],
  ["explain", /explain|what (is|are)|how (do|does)|why|teach|explica|qué es|expliqu|qu'est|समझा|क्या है|বোঝা|কী/i],
];

export function detectIntent(text: string): Intent | null {
  return PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? (findConcept(text) ? "explain" : null);
}

// ── Extractive summary: scores sentences by the frequency of their informative words ──
export function summarize(text: string, max = 4): { sentences: string[]; terms: string[] } | null {
  const sentences = text.replace(/\s+/g, " ").match(/[^.!?।]+[.!?।]+|[^.!?।]+$/g)?.map((s) => s.trim()).filter((s) => s.split(" ").length >= 4) ?? [];
  if (sentences.length < 4) return null;
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{M}]{4,}/gu) ?? [];
  const counts = new Map<string, number>();
  for (const w of sentences.flatMap(words)) if (!STOP.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
  const scored = sentences.map((s, i) => {
    const list = words(s);
    return { s, i, score: list.reduce((sum, w) => sum + (counts.get(w) ?? 0), 0) / Math.max(6, list.length) + (i === 0 ? 0.5 : 0) };
  });
  const keep = Math.min(max, Math.ceil(sentences.length / 3));
  return {
    sentences: scored.sort((a, b) => b.score - a.score).slice(0, Math.max(2, keep)).sort((a, b) => a.i - b.i).map((x) => x.s),
    terms: [...counts].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([w]) => w),
  };
}
const STOP = new Set("this that with from have been were they their there which will would could should about into than then them these those when what where your also more most such some only other over very because between after before while each many much para como pero este esta desde cuando dans avec pour plus sont cette mais leur entre comme".split(" "));

// ── Language ──
type Text = {
  library: string; idea: string; example: string; mistake: string; answers: string; practice: (t: string) => string;
  unknown: (topics: string) => string; help: string;
  weakIntro: string; weakSubject: (s: string, p: number, c: number | null) => string; weakTopic: (t: string, s: string, p: number) => string; weakNone: string; weakNext: string;
  examIntro: string; examNone: string; exam: (s: string, e: string, d: number) => string; examSteps: string[];
  planIntro: string; planDay: (n: number, s: string, t: string) => string; planRest: (n: number) => string; planDue: string; due: (t: string, d: number) => string; planMore: string;
  sumIntro: string; sumTerms: string; sumShort: string;
  classIntro: string; classLine: (c: string, avg: string, ch: number | null, att: string) => string; classLow: (s: string, p: number) => string; topicsIntro: string; noData: string;
  helpStudents: (c: string, n: number) => string; steps: string[]; privacy: string;
  lesson: (t: string) => string; lessonSteps: (t: string) => string[];
};

const TEXT: Record<Locale, Text> = {
  en: {
    library: "The offline library is written in English.",
    idea: "The idea", example: "Worked example", mistake: "Common mistake", answers: "Answers", practice: (t) => `Practice: ${t}`,
    unknown: (t) => `I can't answer that without an AI provider. My offline library covers: ${t}. I can also find your weak topics, plan your study time, prepare you for exams, or summarize text you paste.`,
    help: "Tell me what you need. I can explain a topic, write practice questions, summarize pasted text, or work from your results.",
    weakIntro: "From your own results, these need the most attention:", weakSubject: (s, p, c) => `**${s}**: ${p}% in the latest exam${c !== null && c < 0 ? `, ${-c} points lower than the one before` : ""}`,
    weakTopic: (t, s, p) => `**${t}** (${s}): ${p}% on assignments`, weakNone: "Nothing in your recent results stands out as weak. Keep your routine going and try harder questions in the subject you enjoy least.",
    weakNext: "Start with the first one. Ask me for practice questions on it, and spend 20 minutes a day for a week.",
    examIntro: "Your next exams:", examNone: "No exams are scheduled for you right now.", exam: (s, e, d) => `**${s}** (${e}) in ${d} days`,
    examSteps: ["List every topic and mark each one green, amber or red.", "Start with the red topics while you still have time.", "Do one timed paper a week and note why you lost each mark.", "In the last two days, review your notes and sleep well."],
    planIntro: "A one-week plan based on your results:", planDay: (n, s, t) => `Day ${n}: 45 minutes of **${s}**, on ${t}`, planRest: (n) => `Day ${n}: rest, or 20 minutes of light review`, planDue: "Work due soon:", due: (t, d) => `${t}, due in ${d} days`,
    planMore: "For a longer plan you can tick off, open **Learning roadmap**.",
    sumIntro: "Key points:", sumTerms: "Terms to know:", sumShort: "Paste at least four sentences and I will pull out the key points.",
    classIntro: "How your classes are doing:", classLine: (c, a, ch, att) => `**${c}**: average ${a}${ch === null ? "" : ch >= 0 ? `, up ${ch} points` : `, down ${-ch} points`}. Attendance ${att}`,
    classLow: (s, p) => `Lowest subject: ${s} at ${p}%`, topicsIntro: "Topics with the lowest assignment scores:", noData: "no data yet",
    helpStudents: (c, n) => `**${c}**: ${n} students would benefit from a check-in`,
    steps: ["Talk to each student privately first. Ask what is getting in the way before you suggest anything.", "Change one thing at a time and set a review date within two weeks.", "Use two short small-group sessions on the lowest topic instead of one long one.", "Contact home early with something specific and hopeful."],
    privacy: "Names stay out of this chat. Open **Student success** to see who they are and why.",
    lesson: (t) => `45-minute lesson: ${t}`,
    lessonSteps: (t) => [`**Starter (5 min).** Two quick recall questions from last lesson.`, `**Teach (10 min).** Introduce ${t} with one worked example, thinking aloud.`, `**Guided practice (12 min).** Pairs solve two questions. Circulate and collect errors.`, `**Independent practice (12 min).** Three questions, easy to hard, with a stretch task.`, `**Exit ticket (6 min).** One question. Sort answers into got it, nearly and not yet to plan tomorrow.`],
  },
  hi: {
    library: "ऑफ़लाइन लाइब्रेरी अभी केवल अंग्रेज़ी में है।",
    idea: "मुख्य विचार", example: "हल किया उदाहरण", mistake: "आम गलती", answers: "उत्तर", practice: (t) => `अभ्यास: ${t}`,
    unknown: (t) => `AI सेवा के बिना मैं इसका उत्तर नहीं दे सकता। ऑफ़लाइन लाइब्रेरी में ये विषय हैं: ${t}। मैं आपके कमज़ोर विषय भी खोज सकता हूँ, पढ़ाई की योजना बना सकता हूँ, परीक्षा की तैयारी करा सकता हूँ या पाठ का सारांश दे सकता हूँ।`,
    help: "बताइए क्या चाहिए। मैं विषय समझा सकता हूँ, अभ्यास प्रश्न दे सकता हूँ, सारांश बना सकता हूँ या आपके परिणामों से मदद कर सकता हूँ।",
    weakIntro: "आपके परिणामों के अनुसार इन पर सबसे अधिक ध्यान चाहिए:", weakSubject: (s, p, c) => `**${s}**: पिछली परीक्षा में ${p}%${c !== null && c < 0 ? `, उससे पहले से ${-c} अंक कम` : ""}`,
    weakTopic: (t, s, p) => `**${t}** (${s}): असाइनमेंट में ${p}%`, weakNone: "हाल के परिणामों में कोई विषय कमज़ोर नहीं दिखता। नियमित पढ़ाई जारी रखें और कठिन प्रश्न आज़माएँ।",
    weakNext: "पहले वाले से शुरू करें। उस पर अभ्यास प्रश्न माँगें और एक सप्ताह रोज़ 20 मिनट दें।",
    examIntro: "आपकी अगली परीक्षाएँ:", examNone: "अभी आपकी कोई परीक्षा तय नहीं है।", exam: (s, e, d) => `**${s}** (${e}), ${d} दिन बाद`,
    examSteps: ["सभी टॉपिक लिखें और हर एक को हरा, पीला या लाल चिह्नित करें।", "समय रहते लाल टॉपिक से शुरू करें।", "हर सप्ताह एक पेपर समय बाँधकर हल करें और लिखें कि अंक क्यों कटे।", "आख़िरी दो दिन नोट्स दोहराएँ और पूरी नींद लें।"],
    planIntro: "आपके परिणामों पर आधारित एक सप्ताह की योजना:", planDay: (n, s, t) => `दिन ${n}: **${s}** के 45 मिनट, विषय ${t}`, planRest: (n) => `दिन ${n}: आराम, या 20 मिनट हल्का दोहराव`, planDue: "जल्द जमा करने वाले काम:", due: (t, d) => `${t}, ${d} दिन में`,
    planMore: "लंबी योजना के लिए **लर्निंग रोडमैप** खोलें।",
    sumIntro: "मुख्य बिंदु:", sumTerms: "ज़रूरी शब्द:", sumShort: "कम से कम चार वाक्य चिपकाएँ, मैं मुख्य बिंदु निकाल दूँगा।",
    classIntro: "आपकी कक्षाओं की स्थिति:", classLine: (c, a, ch, att) => `**${c}**: औसत ${a}${ch === null ? "" : ch >= 0 ? `, ${ch} अंक ऊपर` : `, ${-ch} अंक नीचे`}। उपस्थिति ${att}`,
    classLow: (s, p) => `सबसे कम विषय: ${s}, ${p}%`, topicsIntro: "सबसे कम असाइनमेंट अंक वाले टॉपिक:", noData: "अभी डेटा नहीं",
    helpStudents: (c, n) => `**${c}**: ${n} विद्यार्थियों से बात करना उपयोगी होगा`,
    steps: ["पहले हर विद्यार्थी से अकेले में बात करें और पूछें कि दिक्कत क्या है।", "एक बार में एक ही बदलाव करें और दो सप्ताह के भीतर समीक्षा तय करें।", "सबसे कमज़ोर टॉपिक पर दो छोटे समूह सत्र लें।", "घर पर जल्दी और स्पष्ट, सकारात्मक संदेश दें।"],
    privacy: "इस चैट में नाम नहीं दिखाए जाते। नाम और कारण देखने के लिए **Student success** खोलें।",
    lesson: (t) => `45 मिनट का पाठ: ${t}`,
    lessonSteps: (t) => ["**शुरुआत (5 मिनट).** पिछले पाठ से दो त्वरित प्रश्न।", `**सिखाना (10 मिनट).** एक हल किए उदाहरण से ${t} समझाएँ।`, "**निर्देशित अभ्यास (12 मिनट).** जोड़े में दो प्रश्न हल करें, गलतियाँ नोट करें।", "**स्वतंत्र अभ्यास (12 मिनट).** आसान से कठिन तीन प्रश्न।", "**एग्ज़िट टिकट (6 मिनट).** एक प्रश्न। उत्तरों से कल की योजना बनाएँ।"],
  },
  bn: {
    library: "অফলাইন লাইব্রেরি এখন শুধু ইংরেজিতে আছে।",
    idea: "মূল ধারণা", example: "সমাধান করা উদাহরণ", mistake: "সাধারণ ভুল", answers: "উত্তর", practice: (t) => `অনুশীলন: ${t}`,
    unknown: (t) => `AI সেবা ছাড়া আমি এর উত্তর দিতে পারছি না। অফলাইন লাইব্রেরিতে আছে: ${t}। আমি তোমার দুর্বল বিষয় খুঁজতে, পড়ার পরিকল্পনা করতে, পরীক্ষার প্রস্তুতিতে সাহায্য করতে বা লেখার সারাংশ দিতে পারি।`,
    help: "কী দরকার বলো। আমি বিষয় বোঝাতে, অনুশীলনের প্রশ্ন দিতে, সারাংশ করতে বা তোমার ফল দেখে সাহায্য করতে পারি।",
    weakIntro: "তোমার ফল অনুযায়ী এগুলোতে সবচেয়ে বেশি মনোযোগ দরকার:", weakSubject: (s, p, c) => `**${s}**: শেষ পরীক্ষায় ${p}%${c !== null && c < 0 ? `, আগের চেয়ে ${-c} কম` : ""}`,
    weakTopic: (t, s, p) => `**${t}** (${s}): অ্যাসাইনমেন্টে ${p}%`, weakNone: "সাম্প্রতিক ফলে কোনো বিষয় দুর্বল দেখাচ্ছে না। নিয়মিত পড়া চালিয়ে যাও এবং কঠিন প্রশ্ন চেষ্টা করো।",
    weakNext: "প্রথমটি দিয়ে শুরু করো। তার উপর অনুশীলনের প্রশ্ন চাও এবং এক সপ্তাহ প্রতিদিন ২০ মিনিট দাও।",
    examIntro: "তোমার পরের পরীক্ষা:", examNone: "এখন তোমার কোনো পরীক্ষা নির্ধারিত নেই।", exam: (s, e, d) => `**${s}** (${e}), ${d} দিন পরে`,
    examSteps: ["সব টপিক লিখে প্রতিটিকে সবুজ, হলুদ বা লাল চিহ্ন দাও।", "সময় থাকতে লাল টপিক দিয়ে শুরু করো।", "প্রতি সপ্তাহে সময় ধরে একটি প্রশ্নপত্র করো এবং নম্বর কেন কমল লেখো।", "শেষ দুই দিন নোট দেখো এবং ভালো করে ঘুমাও।"],
    planIntro: "তোমার ফলের ভিত্তিতে এক সপ্তাহের পরিকল্পনা:", planDay: (n, s, t) => `দিন ${n}: **${s}** ৪৫ মিনিট, বিষয় ${t}`, planRest: (n) => `দিন ${n}: বিশ্রাম, বা ২০ মিনিট হালকা পড়া`, planDue: "শিগগির জমা দিতে হবে:", due: (t, d) => `${t}, ${d} দিনের মধ্যে`,
    planMore: "লম্বা পরিকল্পনার জন্য **লার্নিং রোডম্যাপ** খোলো।",
    sumIntro: "মূল কথা:", sumTerms: "জরুরি শব্দ:", sumShort: "অন্তত চারটি বাক্য দাও, আমি মূল কথা বের করে দেব।",
    classIntro: "আপনার ক্লাসগুলোর অবস্থা:", classLine: (c, a, ch, att) => `**${c}**: গড় ${a}${ch === null ? "" : ch >= 0 ? `, ${ch} বেড়েছে` : `, ${-ch} কমেছে`}। উপস্থিতি ${att}`,
    classLow: (s, p) => `সবচেয়ে কম বিষয়: ${s}, ${p}%`, topicsIntro: "যেসব টপিকে অ্যাসাইনমেন্টের নম্বর সবচেয়ে কম:", noData: "এখনও তথ্য নেই",
    helpStudents: (c, n) => `**${c}**: ${n} জন শিক্ষার্থীর সঙ্গে কথা বললে উপকার হবে`,
    steps: ["আগে প্রত্যেকের সঙ্গে একান্তে কথা বলুন এবং অসুবিধা কী জানুন।", "একবারে একটি পরিবর্তন করুন এবং দুই সপ্তাহের মধ্যে পর্যালোচনা ঠিক করুন।", "সবচেয়ে দুর্বল টপিকে দুটি ছোট দলীয় সেশন নিন।", "বাড়িতে আগে থেকেই নির্দিষ্ট ও ইতিবাচক বার্তা দিন।"],
    privacy: "এই চ্যাটে নাম দেখানো হয় না। নাম ও কারণ দেখতে **Student success** খুলুন।",
    lesson: (t) => `৪৫ মিনিটের পাঠ: ${t}`,
    lessonSteps: (t) => ["**শুরু (৫ মিনিট).** আগের পাঠ থেকে দুটি দ্রুত প্রশ্ন।", `**শেখানো (১০ মিনিট).** একটি সমাধান করা উদাহরণ দিয়ে ${t} বোঝান।`, "**নির্দেশিত অনুশীলন (১২ মিনিট).** জোড়ায় দুটি প্রশ্ন, ভুলগুলো লিখে রাখুন।", "**একক অনুশীলন (১২ মিনিট).** সহজ থেকে কঠিন তিনটি প্রশ্ন।", "**এক্সিট টিকিট (৬ মিনিট).** একটি প্রশ্ন। উত্তর দেখে পরের দিনের পরিকল্পনা করুন।"],
  },
  es: {
    library: "La biblioteca sin conexión está solo en inglés.",
    idea: "La idea", example: "Ejemplo resuelto", mistake: "Error frecuente", answers: "Respuestas", practice: (t) => `Práctica: ${t}`,
    unknown: (t) => `No puedo responder a eso sin un proveedor de IA. Mi biblioteca sin conexión cubre: ${t}. También puedo encontrar tus temas débiles, planificar tu estudio, preparar exámenes o resumir un texto.`,
    help: "Dime qué necesitas. Puedo explicar un tema, crear ejercicios, resumir un texto o trabajar con tus resultados.",
    weakIntro: "Según tus resultados, esto necesita más atención:", weakSubject: (s, p, c) => `**${s}**: ${p}% en el último examen${c !== null && c < 0 ? `, ${-c} puntos menos que el anterior` : ""}`,
    weakTopic: (t, s, p) => `**${t}** (${s}): ${p}% en tareas`, weakNone: "Nada destaca como débil en tus resultados recientes. Mantén tu rutina y prueba ejercicios más difíciles.",
    weakNext: "Empieza por el primero. Pídeme ejercicios y dedícale 20 minutos al día durante una semana.",
    examIntro: "Tus próximos exámenes:", examNone: "Ahora mismo no tienes exámenes programados.", exam: (s, e, d) => `**${s}** (${e}) en ${d} días`,
    examSteps: ["Haz una lista de temas y marca cada uno en verde, amarillo o rojo.", "Empieza por los rojos mientras hay tiempo.", "Haz un examen cronometrado por semana y anota por qué perdiste cada punto.", "Los dos últimos días, repasa tus apuntes y duerme bien."],
    planIntro: "Un plan de una semana basado en tus resultados:", planDay: (n, s, t) => `Día ${n}: 45 minutos de **${s}**, sobre ${t}`, planRest: (n) => `Día ${n}: descanso, o 20 minutos de repaso ligero`, planDue: "Entregas próximas:", due: (t, d) => `${t}, en ${d} días`,
    planMore: "Para un plan más largo, abre **Ruta de aprendizaje**.",
    sumIntro: "Puntos clave:", sumTerms: "Términos importantes:", sumShort: "Pega al menos cuatro frases y extraeré los puntos clave.",
    classIntro: "Cómo van tus clases:", classLine: (c, a, ch, att) => `**${c}**: media ${a}${ch === null ? "" : ch >= 0 ? `, sube ${ch} puntos` : `, baja ${-ch} puntos`}. Asistencia ${att}`,
    classLow: (s, p) => `Asignatura más baja: ${s}, ${p}%`, topicsIntro: "Temas con las notas más bajas en tareas:", noData: "sin datos",
    helpStudents: (c, n) => `**${c}**: a ${n} estudiantes les vendría bien una conversación`,
    steps: ["Habla primero en privado con cada estudiante y pregunta qué le dificulta el trabajo.", "Cambia una sola cosa a la vez y fija una revisión en dos semanas.", "Haz dos sesiones breves en grupo pequeño sobre el tema más bajo.", "Contacta pronto con la familia, con algo concreto y positivo."],
    privacy: "En este chat no aparecen nombres. Abre **Student success** para ver quiénes son y por qué.",
    lesson: (t) => `Clase de 45 minutos: ${t}`,
    lessonSteps: (t) => ["**Inicio (5 min).** Dos preguntas rápidas de la clase anterior.", `**Explicación (10 min).** Presenta ${t} con un ejemplo resuelto.`, "**Práctica guiada (12 min).** Dos ejercicios en parejas. Recoge los errores.", "**Práctica individual (12 min).** Tres ejercicios, de fácil a difícil.", "**Cierre (6 min).** Una pregunta de salida para planificar la próxima clase."],
  },
  fr: {
    library: "La bibliothèque hors ligne est disponible en anglais seulement.",
    idea: "L'idée", example: "Exemple corrigé", mistake: "Erreur fréquente", answers: "Réponses", practice: (t) => `Exercices : ${t}`,
    unknown: (t) => `Je ne peux pas répondre sans fournisseur d'IA. Ma bibliothèque hors ligne couvre : ${t}. Je peux aussi trouver tes points faibles, planifier tes révisions, préparer un examen ou résumer un texte.`,
    help: "Dis-moi ce qu'il te faut. Je peux expliquer un thème, créer des exercices, résumer un texte ou partir de tes résultats.",
    weakIntro: "D'après tes résultats, voici ce qui demande le plus d'attention :", weakSubject: (s, p, c) => `**${s}** : ${p} % au dernier examen${c !== null && c < 0 ? `, ${-c} points de moins qu'avant` : ""}`,
    weakTopic: (t, s, p) => `**${t}** (${s}) : ${p} % aux devoirs`, weakNone: "Rien ne ressort comme faible dans tes résultats récents. Garde ton rythme et essaie des exercices plus difficiles.",
    weakNext: "Commence par le premier. Demande-moi des exercices et consacre-y 20 minutes par jour pendant une semaine.",
    examIntro: "Tes prochains examens :", examNone: "Aucun examen n'est prévu pour toi actuellement.", exam: (s, e, d) => `**${s}** (${e}) dans ${d} jours`,
    examSteps: ["Liste tous les thèmes et marque chacun en vert, orange ou rouge.", "Commence par les rouges tant qu'il reste du temps.", "Fais un sujet chronométré par semaine et note la cause de chaque point perdu.", "Les deux derniers jours, relis tes notes et dors bien."],
    planIntro: "Un plan d'une semaine basé sur tes résultats :", planDay: (n, s, t) => `Jour ${n} : 45 minutes de **${s}**, sur ${t}`, planRest: (n) => `Jour ${n} : repos, ou 20 minutes de révision légère`, planDue: "À rendre bientôt :", due: (t, d) => `${t}, dans ${d} jours`,
    planMore: "Pour un plan plus long, ouvre **Parcours d'apprentissage**.",
    sumIntro: "Points clés :", sumTerms: "Termes à connaître :", sumShort: "Colle au moins quatre phrases et j'en tirerai les points clés.",
    classIntro: "Où en sont tes classes :", classLine: (c, a, ch, att) => `**${c}** : moyenne ${a}${ch === null ? "" : ch >= 0 ? `, en hausse de ${ch} points` : `, en baisse de ${-ch} points`}. Présence ${att}`,
    classLow: (s, p) => `Matière la plus basse : ${s}, ${p} %`, topicsIntro: "Thèmes aux notes les plus basses :", noData: "pas de données",
    helpStudents: (c, n) => `**${c}** : un échange serait utile à ${n} élèves`,
    steps: ["Parle d'abord en privé avec chaque élève et demande ce qui bloque.", "Change une seule chose à la fois et fixe un bilan sous deux semaines.", "Prévois deux courtes séances en petit groupe sur le thème le plus bas.", "Contacte tôt la famille, avec un message précis et positif."],
    privacy: "Aucun nom n'apparaît dans ce chat. Ouvre **Student success** pour voir qui et pourquoi.",
    lesson: (t) => `Cours de 45 minutes : ${t}`,
    lessonSteps: (t) => ["**Mise en route (5 min).** Deux questions rapides sur le cours précédent.", `**Explication (10 min).** Présente ${t} avec un exemple corrigé.`, "**Pratique guidée (12 min).** Deux exercices en binôme. Relève les erreurs.", "**Pratique autonome (12 min).** Trois exercices, du plus simple au plus difficile.", "**Bilan (6 min).** Une question de sortie pour préparer la suite."],
  },
};

const list = (items: string[]) => items.map((i) => `- ${i}`).join("\n");
const steps = (items: string[]) => items.map((s, i) => `${i + 1}. ${s}`).join("\n");

export function pickQuestions(concept: Concept, count: number, rand: () => number): QA[] {
  const out = [...concept.questions];
  for (let tries = 0; concept.generate && out.length < count && tries < 20; tries++) {
    const extra = concept.generate(rand);
    if (!out.some((q) => q.q === extra.q)) out.push(extra);
  }
  return out.slice(0, count);
}

export function answerOffline(message: string, context: AssistantContext, locale: Locale, hint?: Intent | null, rand: () => number = Math.random): string {
  const t = TEXT[locale];
  const note = locale === "en" ? "" : `\n\n*${t.library}*`;
  const intent = hint ?? detectIntent(message);
  const weakest = context.audience === "student" ? context.student.weakTopics[0]?.topic : context.topics[0]?.topic;
  const concept = findConcept(message) ?? (intent === "practice" || intent === "quiz" || intent === "assignment" || intent === "lesson" ? findConcept(weakest ?? "") : undefined);
  const topics = CONCEPTS.map((c) => c.topic).join(", ");
  const questions = (count: number) => {
    if (!concept) return t.unknown(topics);
    const set = pickQuestions(concept, count, rand);
    return `### ${t.practice(concept.topic)}\n${steps(set.map((q) => q.q))}\n\n**${t.answers}**\n${steps(set.map((q) => q.a))}${note}`;
  };

  switch (intent) {
    case "explain":
      return concept
        ? `### ${concept.topic}\n**${t.idea}.** ${concept.idea}\n\n**${t.example}.** ${concept.example.replaceAll("\n", "  \n")}\n\n**${t.mistake}.** ${concept.mistake}${note}`
        : t.unknown(topics);
    case "practice":
      return questions(4);
    case "quiz":
      return questions(5);
    case "assignment":
      return questions(4);
    case "summarize": {
      const body = message.replace(/^[^:\n]{0,80}[:\n]/, "");
      const result = summarize(body);
      return result ? `### ${t.sumIntro}\n${list(result.sentences)}${result.terms.length ? `\n\n**${t.sumTerms}** ${result.terms.join(", ")}` : ""}` : t.sumShort;
    }
    case "lesson": {
      if (!concept) return t.unknown(topics);
      return `### ${t.lesson(concept.topic)}\n${steps(t.lessonSteps(concept.topic))}\n\n**${t.example}.** ${concept.example.replaceAll("\n", "  \n")}\n\n**${t.mistake}.** ${concept.mistake}${note}`;
    }
    case "exam": {
      if (context.exams.length === 0) return t.examNone;
      const exams = context.audience === "student" ? context.exams : context.exams.slice(0, 6);
      return `### ${t.examIntro}\n${list(exams.map((e) => t.exam(e.subject, context.audience === "student" ? e.exam : e.className, e.inDays)))}\n\n${steps(t.examSteps)}`;
    }
    case "weak":
      if (context.audience === "student") {
        const { weakSubjects, weakTopics } = context.student;
        if (weakSubjects.length + weakTopics.length === 0) return t.weakNone;
        return `### ${t.weakIntro}\n${list([...weakTopics.slice(0, 3).map((w) => t.weakTopic(w.topic, w.subject, w.percent)), ...weakSubjects.slice(0, 3).map((w) => t.weakSubject(w.name, w.percent, w.change))])}\n\n${t.weakNext}`;
      }
      break;
    case "plan":
      if (context.audience === "student") {
        const { weakTopics, weakSubjects, openAssignments } = context.student;
        const pool = [
          ...weakTopics.map((w) => ({ s: w.subject, t: w.topic })),
          ...weakSubjects.map((w) => ({ s: w.name, t: context.exams.find((e) => e.subject === w.name)?.exam ?? w.name })),
          ...context.exams.map((e) => ({ s: e.subject, t: e.exam })),
        ].filter((x, i, all) => all.findIndex((y) => y.s === x.s && y.t === x.t) === i);
        if (pool.length === 0) return t.help;
        const days = Array.from({ length: 7 }, (_, i) => (i === 3 || i === 6 ? t.planRest(i + 1) : t.planDay(i + 1, pool[(i > 3 ? i - 1 : i) % pool.length].s, pool[(i > 3 ? i - 1 : i) % pool.length].t)));
        const due = openAssignments.length ? `\n\n**${t.planDue}**\n${list(openAssignments.slice(0, 4).map((a) => t.due(a.title, a.inDays)))}` : "";
        return `### ${t.planIntro}\n${list(days)}${due}\n\n${t.planMore}`;
      }
      break;
    case "interventions":
      if (context.audience === "educator") {
        const need = context.classes.filter((c) => c.checkIns > 0).map((c) => t.helpStudents(c.name, c.checkIns));
        return `${need.length ? `${list(need)}\n\n` : ""}${steps(t.steps)}\n\n${t.privacy}`;
      }
      break;
    case "classes":
      break;
    default:
      return message.trim().split(/\s+/).length <= 3 ? t.help : t.unknown(topics);
  }

  if (context.audience === "educator") {
    const pct = (v: number | null) => (v === null ? t.noData : `${Math.round(v)}%`);
    const lines = context.classes.map((c) => `${t.classLine(c.name, pct(c.average), c.averageChange === null ? null : Math.round(c.averageChange), pct(c.attendance))}${c.subjects[0] ? `. ${t.classLow(c.subjects[0].subject, Math.round(c.subjects[0].average))}` : ""}`);
    const low = context.topics.slice(0, 3).map((x) => `**${x.topic}** (${x.className}): ${x.percent}%`);
    return `### ${t.classIntro}\n${list(lines)}${low.length ? `\n\n**${t.topicsIntro}**\n${list(low)}` : ""}`;
  }
  return t.help;
}
