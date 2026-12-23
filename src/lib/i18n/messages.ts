import type { Locale } from "./config";

/**
 * Interface text for the landing page, sign-in, navigation, dashboards' greetings, the assistant
 * and settings. English is the reference: a missing key in another language is a type error.
 */
const en = {
  tagline: "Empowering every student. Predicting every opportunity.",
  nav_groups: { overview: "Overview", learning: "Learning", school: "School", connect: "Connect", system: "System" },
  nav: {
    dashboard: "Dashboard", insights: "Institution insights", success: "Student success", students: "Students", people: "People", academics: "Classes and subjects",
    attendance: "Attendance", exams: "Exams and results", assignments: "Assignments", timetable: "Timetable", fees: "Fees", scholarships: "Scholarships", analytics: "Analytics",
    assistant: "AI assistant", roadmap: "Learning roadmap", portfolio: "Portfolio", messages: "Messages", announcements: "Announcements", notifications: "Notifications",
    audit: "Audit log", institutions: "Institutions", settings: "Settings",
  },
  shell: { skip: "Skip to content", menu: "Open menu", signOut: "Sign out", unread: "unread", main: "Main navigation" },
  greeting: { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening" },
  auth: {
    signIn: "Sign in", email: "Email", password: "Password", wrong: "That email and password do not match an active account.", noAccount: "New here?", register: "Request an account",
    haveAccount: "Already have an account?", demoTitle: "Open the demo school", demoText: "Pick a role. No password needed, and every record is invented.", welcome: "Sign in to your school",
  },
  landing: {
    heroTitle: "Notice sooner. Help earlier.", heroText: "EDUVANCE AI shows teachers which students could use a check-in, and exactly why.",
    demo: "Open the demo", how: "How the score works", signIn: "Sign in",
  },
  assistant: {
    title: "AI assistant", placeholder: "Ask about a topic, your results or your next exam", send: "Send", stop: "Stop", newChat: "New chat", history: "Past chats",
    thinking: "Working on it", retry: "Try again", offline: "No AI provider is connected. Answers come from the built-in rules engine, your school records and an offline library.",
    online: "Answers are written by Claude and can be wrong. Check anything important.", privacy: "No names or contact details are sent to the AI provider.",
    emptyStudent: "What do you want to work on?", emptyTeacher: "What do you need for class?", helpful: "Helpful", notHelpful: "Not helpful",
    prompts: {
      weak: "Which topics should I improve first?", plan: "Make me a study plan for this week", exam: "Help me prepare for my next exam", explain: "Explain quadratic equations with an example",
      practice: "Give me practice questions on electric circuits", summarize: "Summarize this text:", classes: "How are my classes doing?", lesson: "Write a lesson plan on trigonometry",
      quiz: "Create a quiz on chemical bonding", assignment: "Suggest assignment questions on probability", interventions: "What support strategies should I try this week?",
    },
  },
  settings: {
    title: "Settings", language: "Language", appearance: "Appearance", light: "Light", dark: "Dark", contrast: "High contrast", textSize: "Text size",
    standard: "Standard", large: "Large", larger: "Larger", largest: "Largest",
  },
};

export type Messages = typeof en;

const hi: Messages = {
  tagline: "हर विद्यार्थी को सशक्त बनाना। हर अवसर को पहचानना।",
  nav_groups: { overview: "अवलोकन", learning: "पढ़ाई", school: "विद्यालय", connect: "संपर्क", system: "सिस्टम" },
  nav: {
    dashboard: "डैशबोर्ड", insights: "संस्थान की जानकारी", success: "विद्यार्थी सफलता", students: "विद्यार्थी", people: "लोग", academics: "कक्षाएँ और विषय",
    attendance: "उपस्थिति", exams: "परीक्षा और परिणाम", assignments: "असाइनमेंट", timetable: "समय-सारणी", fees: "शुल्क", scholarships: "छात्रवृत्ति", analytics: "विश्लेषण",
    assistant: "AI सहायक", roadmap: "लर्निंग रोडमैप", portfolio: "पोर्टफ़ोलियो", messages: "संदेश", announcements: "घोषणाएँ", notifications: "सूचनाएँ",
    audit: "ऑडिट लॉग", institutions: "संस्थान", settings: "सेटिंग्स",
  },
  shell: { skip: "मुख्य सामग्री पर जाएँ", menu: "मेन्यू खोलें", signOut: "साइन आउट", unread: "अपठित", main: "मुख्य नेविगेशन" },
  greeting: { morning: "सुप्रभात", afternoon: "नमस्कार", evening: "शुभ संध्या" },
  auth: {
    signIn: "साइन इन", email: "ईमेल", password: "पासवर्ड", wrong: "यह ईमेल और पासवर्ड किसी सक्रिय खाते से मेल नहीं खाते।", noAccount: "नए हैं?", register: "खाते का अनुरोध करें",
    haveAccount: "पहले से खाता है?", demoTitle: "डेमो विद्यालय खोलें", demoText: "एक भूमिका चुनें। पासवर्ड की ज़रूरत नहीं, और सारा डेटा काल्पनिक है।", welcome: "अपने विद्यालय में साइन इन करें",
  },
  landing: {
    heroTitle: "जल्दी पहचानें। पहले मदद करें।", heroText: "EDUVANCE AI शिक्षकों को दिखाता है कि किस विद्यार्थी से बात करनी चाहिए, और ठीक-ठीक क्यों।",
    demo: "डेमो खोलें", how: "स्कोर कैसे बनता है", signIn: "साइन इन",
  },
  assistant: {
    title: "AI सहायक", placeholder: "किसी विषय, अपने परिणाम या अगली परीक्षा के बारे में पूछें", send: "भेजें", stop: "रोकें", newChat: "नई चैट", history: "पिछली चैट",
    thinking: "उत्तर तैयार हो रहा है", retry: "फिर कोशिश करें", offline: "कोई AI सेवा जुड़ी नहीं है। उत्तर अंतर्निहित नियम इंजन, विद्यालय रिकॉर्ड और ऑफ़लाइन लाइब्रेरी से आते हैं।",
    online: "उत्तर Claude लिखता है और ग़लत हो सकते हैं। ज़रूरी बातें जाँच लें।", privacy: "AI सेवा को कोई नाम या संपर्क जानकारी नहीं भेजी जाती।",
    emptyStudent: "आज किस पर काम करना है?", emptyTeacher: "कक्षा के लिए क्या चाहिए?", helpful: "उपयोगी", notHelpful: "उपयोगी नहीं",
    prompts: {
      weak: "मुझे पहले कौन से टॉपिक सुधारने चाहिए?", plan: "इस सप्ताह के लिए अध्ययन योजना बनाओ", exam: "मेरी अगली परीक्षा की तैयारी में मदद करो", explain: "द्विघात समीकरण उदाहरण के साथ समझाओ",
      practice: "विद्युत परिपथ पर अभ्यास प्रश्न दो", summarize: "इस पाठ का सारांश दो:", classes: "मेरी कक्षाएँ कैसी चल रही हैं?", lesson: "त्रिकोणमिति पर पाठ योजना लिखो",
      quiz: "रासायनिक आबंध पर क्विज़ बनाओ", assignment: "प्रायिकता पर असाइनमेंट प्रश्न सुझाओ", interventions: "इस सप्ताह सहायता के कौन से तरीके आज़माऊँ?",
    },
  },
  settings: {
    title: "सेटिंग्स", language: "भाषा", appearance: "रूप", light: "हल्का", dark: "गहरा", contrast: "उच्च कंट्रास्ट", textSize: "अक्षर का आकार",
    standard: "सामान्य", large: "बड़ा", larger: "और बड़ा", largest: "सबसे बड़ा",
  },
};

const bn: Messages = {
  tagline: "প্রতিটি শিক্ষার্থীর শক্তি। প্রতিটি সুযোগের পূর্বাভাস।",
  nav_groups: { overview: "এক নজরে", learning: "শেখা", school: "বিদ্যালয়", connect: "যোগাযোগ", system: "সিস্টেম" },
  nav: {
    dashboard: "ড্যাশবোর্ড", insights: "প্রতিষ্ঠানের তথ্য", success: "শিক্ষার্থীর সাফল্য", students: "শিক্ষার্থী", people: "ব্যবহারকারী", academics: "শ্রেণি ও বিষয়",
    attendance: "উপস্থিতি", exams: "পরীক্ষা ও ফল", assignments: "অ্যাসাইনমেন্ট", timetable: "রুটিন", fees: "ফি", scholarships: "বৃত্তি", analytics: "বিশ্লেষণ",
    assistant: "AI সহায়ক", roadmap: "লার্নিং রোডম্যাপ", portfolio: "পোর্টফোলিও", messages: "বার্তা", announcements: "ঘোষণা", notifications: "বিজ্ঞপ্তি",
    audit: "অডিট লগ", institutions: "প্রতিষ্ঠান", settings: "সেটিংস",
  },
  shell: { skip: "মূল অংশে যান", menu: "মেনু খুলুন", signOut: "সাইন আউট", unread: "অপঠিত", main: "প্রধান মেনু" },
  greeting: { morning: "সুপ্রভাত", afternoon: "শুভ অপরাহ্ন", evening: "শুভ সন্ধ্যা" },
  auth: {
    signIn: "সাইন ইন", email: "ইমেইল", password: "পাসওয়ার্ড", wrong: "এই ইমেইল ও পাসওয়ার্ড কোনো সক্রিয় অ্যাকাউন্টের সঙ্গে মেলে না।", noAccount: "নতুন?", register: "অ্যাকাউন্টের অনুরোধ করুন",
    haveAccount: "অ্যাকাউন্ট আছে?", demoTitle: "ডেমো বিদ্যালয় খুলুন", demoText: "একটি ভূমিকা বেছে নিন। পাসওয়ার্ড লাগবে না, সব তথ্য কাল্পনিক।", welcome: "আপনার বিদ্যালয়ে সাইন ইন করুন",
  },
  landing: {
    heroTitle: "আগে বুঝুন। আগে পাশে দাঁড়ান।", heroText: "কোন শিক্ষার্থীর সঙ্গে কথা বলা দরকার এবং ঠিক কেন, EDUVANCE AI শিক্ষককে তা দেখায়।",
    demo: "ডেমো খুলুন", how: "স্কোর কীভাবে হয়", signIn: "সাইন ইন",
  },
  assistant: {
    title: "AI সহায়ক", placeholder: "কোনো বিষয়, তোমার ফল বা পরের পরীক্ষা নিয়ে জিজ্ঞাসা করো", send: "পাঠাও", stop: "থামাও", newChat: "নতুন চ্যাট", history: "আগের চ্যাট",
    thinking: "উত্তর তৈরি হচ্ছে", retry: "আবার চেষ্টা করো", offline: "কোনো AI সেবা যুক্ত নেই। উত্তর আসছে নিয়মভিত্তিক ইঞ্জিন, বিদ্যালয়ের রেকর্ড ও অফলাইন লাইব্রেরি থেকে।",
    online: "উত্তর Claude লেখে এবং ভুল হতে পারে। জরুরি বিষয় যাচাই করো।", privacy: "AI সেবায় কোনো নাম বা যোগাযোগের তথ্য পাঠানো হয় না।",
    emptyStudent: "আজ কী নিয়ে কাজ করবে?", emptyTeacher: "ক্লাসের জন্য কী দরকার?", helpful: "কাজে লেগেছে", notHelpful: "কাজে লাগেনি",
    prompts: {
      weak: "কোন টপিকগুলো আগে ঠিক করা উচিত?", plan: "এই সপ্তাহের পড়ার পরিকল্পনা করো", exam: "পরের পরীক্ষার প্রস্তুতিতে সাহায্য করো", explain: "উদাহরণসহ দ্বিঘাত সমীকরণ বোঝাও",
      practice: "বিদ্যুৎ বর্তনী নিয়ে অনুশীলনের প্রশ্ন দাও", summarize: "এই লেখাটির সারাংশ দাও:", classes: "আমার ক্লাসগুলো কেমন চলছে?", lesson: "ত্রিকোণমিতির পাঠ পরিকল্পনা লেখো",
      quiz: "রাসায়নিক বন্ধন নিয়ে কুইজ বানাও", assignment: "সম্ভাবনা নিয়ে অ্যাসাইনমেন্টের প্রশ্ন দাও", interventions: "এই সপ্তাহে কোন সহায়তা চেষ্টা করব?",
    },
  },
  settings: {
    title: "সেটিংস", language: "ভাষা", appearance: "চেহারা", light: "হালকা", dark: "গাঢ়", contrast: "উচ্চ কনট্রাস্ট", textSize: "লেখার আকার",
    standard: "সাধারণ", large: "বড়", larger: "আরও বড়", largest: "সবচেয়ে বড়",
  },
};

const es: Messages = {
  tagline: "Impulsar a cada estudiante. Anticipar cada oportunidad.",
  nav_groups: { overview: "Resumen", learning: "Aprendizaje", school: "Centro", connect: "Contacto", system: "Sistema" },
  nav: {
    dashboard: "Panel", insights: "Análisis del centro", success: "Éxito estudiantil", students: "Estudiantes", people: "Personas", academics: "Clases y asignaturas",
    attendance: "Asistencia", exams: "Exámenes y notas", assignments: "Tareas", timetable: "Horario", fees: "Pagos", scholarships: "Becas", analytics: "Analítica",
    assistant: "Asistente de IA", roadmap: "Ruta de aprendizaje", portfolio: "Portafolio", messages: "Mensajes", announcements: "Anuncios", notifications: "Notificaciones",
    audit: "Registro de auditoría", institutions: "Centros", settings: "Ajustes",
  },
  shell: { skip: "Ir al contenido", menu: "Abrir menú", signOut: "Cerrar sesión", unread: "sin leer", main: "Navegación principal" },
  greeting: { morning: "Buenos días", afternoon: "Buenas tardes", evening: "Buenas noches" },
  auth: {
    signIn: "Iniciar sesión", email: "Correo electrónico", password: "Contraseña", wrong: "Ese correo y esa contraseña no corresponden a una cuenta activa.", noAccount: "¿Primera vez aquí?", register: "Solicitar una cuenta",
    haveAccount: "¿Ya tienes cuenta?", demoTitle: "Abrir el centro de demostración", demoText: "Elige un perfil. No hace falta contraseña y todos los datos son inventados.", welcome: "Inicia sesión en tu centro",
  },
  landing: {
    heroTitle: "Detectar antes. Ayudar a tiempo.", heroText: "EDUVANCE AI muestra al profesorado qué estudiantes necesitan una conversación, y exactamente por qué.",
    demo: "Abrir la demo", how: "Cómo funciona la puntuación", signIn: "Iniciar sesión",
  },
  assistant: {
    title: "Asistente de IA", placeholder: "Pregunta por un tema, tus resultados o tu próximo examen", send: "Enviar", stop: "Detener", newChat: "Nuevo chat", history: "Chats anteriores",
    thinking: "Preparando la respuesta", retry: "Reintentar", offline: "No hay un proveedor de IA conectado. Las respuestas vienen del motor de reglas, los registros del centro y una biblioteca sin conexión.",
    online: "Las respuestas las escribe Claude y pueden contener errores. Comprueba lo importante.", privacy: "No se envían nombres ni datos de contacto al proveedor de IA.",
    emptyStudent: "¿En qué quieres trabajar?", emptyTeacher: "¿Qué necesitas para clase?", helpful: "Útil", notHelpful: "No me sirve",
    prompts: {
      weak: "¿Qué temas debería mejorar primero?", plan: "Hazme un plan de estudio para esta semana", exam: "Ayúdame a preparar mi próximo examen", explain: "Explica las ecuaciones cuadráticas con un ejemplo",
      practice: "Dame ejercicios sobre circuitos eléctricos", summarize: "Resume este texto:", classes: "¿Cómo van mis clases?", lesson: "Escribe un plan de clase sobre trigonometría",
      quiz: "Crea un cuestionario sobre enlaces químicos", assignment: "Sugiere preguntas de tarea sobre probabilidad", interventions: "¿Qué estrategias de apoyo pruebo esta semana?",
    },
  },
  settings: {
    title: "Ajustes", language: "Idioma", appearance: "Apariencia", light: "Claro", dark: "Oscuro", contrast: "Alto contraste", textSize: "Tamaño del texto",
    standard: "Normal", large: "Grande", larger: "Más grande", largest: "Máximo",
  },
};

const fr: Messages = {
  tagline: "Donner à chaque élève les moyens de réussir. Anticiper chaque opportunité.",
  nav_groups: { overview: "Vue d'ensemble", learning: "Apprentissage", school: "École", connect: "Échanges", system: "Système" },
  nav: {
    dashboard: "Tableau de bord", insights: "Analyse de l'école", success: "Réussite des élèves", students: "Élèves", people: "Personnes", academics: "Classes et matières",
    attendance: "Présences", exams: "Examens et notes", assignments: "Devoirs", timetable: "Emploi du temps", fees: "Frais", scholarships: "Bourses", analytics: "Statistiques",
    assistant: "Assistant IA", roadmap: "Parcours d'apprentissage", portfolio: "Portfolio", messages: "Messages", announcements: "Annonces", notifications: "Notifications",
    audit: "Journal d'audit", institutions: "Établissements", settings: "Réglages",
  },
  shell: { skip: "Aller au contenu", menu: "Ouvrir le menu", signOut: "Se déconnecter", unread: "non lues", main: "Navigation principale" },
  greeting: { morning: "Bonjour", afternoon: "Bon après-midi", evening: "Bonsoir" },
  auth: {
    signIn: "Se connecter", email: "E-mail", password: "Mot de passe", wrong: "Cet e-mail et ce mot de passe ne correspondent à aucun compte actif.", noAccount: "Première visite ?", register: "Demander un compte",
    haveAccount: "Déjà un compte ?", demoTitle: "Ouvrir l'école de démonstration", demoText: "Choisissez un rôle. Aucun mot de passe, et toutes les données sont inventées.", welcome: "Connectez-vous à votre école",
  },
  landing: {
    heroTitle: "Repérer plus tôt. Aider à temps.", heroText: "EDUVANCE AI montre aux enseignants quels élèves ont besoin d'un échange, et exactement pourquoi.",
    demo: "Ouvrir la démo", how: "Comment le score est calculé", signIn: "Se connecter",
  },
  assistant: {
    title: "Assistant IA", placeholder: "Pose une question sur un thème, tes résultats ou ton prochain examen", send: "Envoyer", stop: "Arrêter", newChat: "Nouveau chat", history: "Chats précédents",
    thinking: "Réponse en préparation", retry: "Réessayer", offline: "Aucun fournisseur d'IA n'est connecté. Les réponses viennent du moteur de règles, des dossiers de l'école et d'une bibliothèque hors ligne.",
    online: "Les réponses sont écrites par Claude et peuvent être fausses. Vérifiez ce qui compte.", privacy: "Aucun nom ni coordonnée n'est envoyé au fournisseur d'IA.",
    emptyStudent: "Sur quoi veux-tu travailler ?", emptyTeacher: "De quoi avez-vous besoin pour la classe ?", helpful: "Utile", notHelpful: "Pas utile",
    prompts: {
      weak: "Quels thèmes dois-je améliorer en premier ?", plan: "Fais-moi un plan de révision pour cette semaine", exam: "Aide-moi à préparer mon prochain examen", explain: "Explique les équations du second degré avec un exemple",
      practice: "Donne-moi des exercices sur les circuits électriques", summarize: "Résume ce texte :", classes: "Comment vont mes classes ?", lesson: "Écris un plan de cours sur la trigonométrie",
      quiz: "Crée un quiz sur les liaisons chimiques", assignment: "Propose des questions de devoir sur les probabilités", interventions: "Quelles stratégies de soutien essayer cette semaine ?",
    },
  },
  settings: {
    title: "Réglages", language: "Langue", appearance: "Apparence", light: "Clair", dark: "Sombre", contrast: "Contraste élevé", textSize: "Taille du texte",
    standard: "Normale", large: "Grande", larger: "Plus grande", largest: "Maximale",
  },
};

export const MESSAGES: Record<Locale, Messages> = { en, hi, bn, es, fr };
