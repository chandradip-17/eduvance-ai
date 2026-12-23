/** Curated offline library. It covers every topic in the demo curriculum, so the assistant is useful without an AI provider. */

export type QA = { q: string; a: string };
export type Concept = {
  topic: string; subject: string; match: RegExp;
  idea: string; example: string; mistake: string; questions: QA[];
  generate?: (rand: () => number) => QA;
};

const int = (rand: () => number, min: number, max: number) => min + Math.floor(rand() * (max - min + 1));

export const CONCEPTS: Concept[] = [
  {
    topic: "Quadratic equations", subject: "Mathematics", match: /quadrat|parabol|factoris|factoriz|द्विघात|দ্বিঘাত|cuadrátic|second degré/i,
    idea: "A quadratic equation has the form ax² + bx + c = 0. Its graph is a parabola, and the solutions are where that curve crosses the x-axis. You can factorise, complete the square, or use x = (−b ± √(b² − 4ac)) / 2a.",
    example: "x² − 5x + 6 = 0. Find two numbers that multiply to 6 and add to −5: −2 and −3. So (x − 2)(x − 3) = 0, which gives x = 2 or x = 3.",
    mistake: "Dividing both sides by x. That silently throws away the solution x = 0. Move everything to one side and factorise instead.",
    questions: [
      { q: "Without solving, how many real solutions does 2x² + 3x + 5 = 0 have?", a: "None. b² − 4ac = 9 − 40 = −31, which is negative." },
      { q: "A garden is 3 m longer than it is wide and has an area of 40 m². Find its width.", a: "w(w + 3) = 40 gives w² + 3w − 40 = 0, so (w + 8)(w − 5) = 0. The width is 5 m." },
      { q: "Write x² + 6x + 2 in completed-square form.", a: "(x + 3)² − 7" },
    ],
    generate: (r) => { const p = int(r, 1, 7), s = int(r, 2, 9); return { q: `Solve x² − ${p + s}x + ${p * s} = 0.`, a: `(x − ${p})(x − ${s}) = 0, so x = ${p}${p === s ? " (repeated)" : ` or x = ${s}`}.` }; },
  },
  {
    topic: "Trigonometry", subject: "Mathematics", match: /trigono|\bsin(e)?\b|cosine|tangent|soh ?cah|त्रिकोण|ত্রিকোণ/i,
    idea: "In a right-angled triangle, the ratio between two sides depends only on the angle. Sine is opposite over hypotenuse, cosine is adjacent over hypotenuse, and tangent is opposite over adjacent.",
    example: "A ladder 5 m long leans at 60° to the ground. The height it reaches is 5 × sin 60° ≈ 4.33 m, because height is opposite the angle and the ladder is the hypotenuse.",
    mistake: "Labelling the sides before choosing the angle. Opposite and adjacent swap when you switch angles, so mark the angle first.",
    questions: [
      { q: "A tree casts a 12 m shadow when the sun is 35° above the horizon. How tall is the tree?", a: "12 × tan 35° ≈ 8.4 m" },
      { q: "Find the angle whose opposite side is 3 and hypotenuse is 6.", a: "sin⁻¹(3/6) = 30°" },
      { q: "If sin θ = 0.6 in a right triangle, what is cos θ?", a: "0.8, because 0.6² + 0.8² = 1." },
    ],
    generate: (r) => { const h = int(r, 4, 20), a = [30, 45, 60][int(r, 0, 2)]; return { q: `A right triangle has a hypotenuse of ${h} cm and an angle of ${a}°. Find the side opposite that angle.`, a: `${h} × sin ${a}° ≈ ${(h * Math.sin((a * Math.PI) / 180)).toFixed(1)} cm` }; },
  },
  {
    topic: "Probability", subject: "Mathematics", match: /probab|chance|dice|प्रायिकता|সম্ভাবনা/i,
    idea: "Probability measures how likely an event is, from 0 (impossible) to 1 (certain). When outcomes are equally likely, it is favourable outcomes divided by all outcomes. For independent events that both happen, multiply.",
    example: "Rolling two dice, the chance of two sixes is 1/6 × 1/6 = 1/36. The chance of at least one six is 1 − (5/6 × 5/6) = 11/36.",
    mistake: "Adding probabilities for “at least one”. Work out the chance of none and subtract it from 1.",
    questions: [
      { q: "A fair coin lands heads four times in a row. What is the chance of heads next time?", a: "1/2. The coin has no memory." },
      { q: "Two cards are drawn without replacement from a 52-card deck. What is the chance both are aces?", a: "4/52 × 3/51 = 1/221" },
      { q: "P(rain) is 0.3 each day, independently. What is the chance of at least one rainy day in two?", a: "1 − 0.7² = 0.51" },
    ],
    generate: (r) => { const a = int(r, 2, 8), b = int(r, 2, 8); return { q: `A bag holds ${a} red and ${b} blue counters. One is picked at random. What is the probability it is red?`, a: `${a}/${a + b} ≈ ${(a / (a + b)).toFixed(2)}` }; },
  },
  {
    topic: "Newton's laws", subject: "Physics", match: /newton|inertia|f ?= ?ma|न्यूटन|নিউটন/i,
    idea: "First: an object keeps its velocity unless a net force acts. Second: net force equals mass times acceleration, F = ma. Third: forces come in pairs, equal in size and opposite in direction, acting on different objects.",
    example: "Pushing a 20 kg trolley with 60 N against 20 N of friction leaves a net force of 40 N, so it accelerates at 40 / 20 = 2 m/s².",
    mistake: "Thinking third-law pairs cancel out. They act on different objects, so they never cancel each other.",
    questions: [
      { q: "A book rests on a table. Is the table's push on the book the third-law partner of the book's weight?", a: "No. Both act on the book. The partner of its weight is the book's gravitational pull on the Earth." },
      { q: "Why do passengers lurch forward when a bus brakes?", a: "Their bodies keep moving at the old speed until a force slows them. That is the first law." },
      { q: "The net force on an object doubles and its mass halves. What happens to its acceleration?", a: "It becomes four times larger." },
    ],
    generate: (r) => { const m = int(r, 2, 15), a = int(r, 2, 8); return { q: `What net force gives a ${m} kg object an acceleration of ${a} m/s²?`, a: `F = ma = ${m} × ${a} = ${m * a} N` }; },
  },
  {
    topic: "Electric circuits", subject: "Physics", match: /circuit|ohm|voltage|resist|current electricity|विद्युत|বিদ্যুৎ|circuito/i,
    idea: "Voltage pushes charge, current is the flow, and resistance opposes it: V = IR. In series the current is the same everywhere and resistances add. In parallel the voltage is the same across each branch.",
    example: "Two 6 Ω resistors in series with a 12 V battery give 12 Ω in total, so the current is 1 A. In parallel they give 3 Ω, so the current is 4 A.",
    mistake: "Believing current is used up as it passes a lamp. Energy is transferred, but the same current returns to the battery.",
    questions: [
      { q: "Why do lamps at home stay lit when one fails?", a: "They are wired in parallel, so each has its own complete path." },
      { q: "Find the combined resistance of 4 Ω and 12 Ω in parallel.", a: "1/R = 1/4 + 1/12 = 1/3, so R = 3 Ω" },
      { q: "A 9 V battery drives 0.5 A. What power does it supply?", a: "P = VI = 4.5 W" },
    ],
    generate: (r) => { const i = int(r, 1, 5), o = int(r, 2, 12); return { q: `A current of ${i} A flows through a ${o} Ω resistor. What is the voltage across it?`, a: `V = IR = ${i} × ${o} = ${i * o} V` }; },
  },
  {
    topic: "Waves", subject: "Physics", match: /\bwaves?\b|frequency|wavelength|तरंग|তরঙ্গ|\bondas?\b|\bondes?\b/i,
    idea: "A wave carries energy without carrying matter. Speed equals frequency times wavelength: v = fλ. Transverse waves vibrate across the direction of travel, longitudinal waves vibrate along it.",
    example: "A sound of 440 Hz travelling at 340 m/s has a wavelength of 340 / 440 ≈ 0.77 m.",
    mistake: "Assuming a louder sound travels faster. Loudness depends on amplitude, while speed depends on the material.",
    questions: [
      { q: "Is sound transverse or longitudinal?", a: "Longitudinal. The air vibrates back and forth along the direction of travel." },
      { q: "A wave's frequency doubles in the same material. What happens to its wavelength?", a: "It halves, because the speed stays the same." },
      { q: "Why do you see lightning before you hear thunder?", a: "Light travels about a million times faster than sound in air." },
    ],
    generate: (r) => { const f = int(r, 2, 20), l = int(r, 2, 9); return { q: `A wave has a frequency of ${f} Hz and a wavelength of ${l} m. How fast does it travel?`, a: `v = fλ = ${f} × ${l} = ${f * l} m/s` }; },
  },
  {
    topic: "Chemical bonding", subject: "Chemistry", match: /bond|ionic|covalent|रासायनिक आबंध|বন্ধন|enlace|liaison/i,
    idea: "Atoms bond to reach a more stable outer shell. Ionic bonds form when a metal gives electrons to a non-metal. Covalent bonds form when non-metals share electrons. In metals, electrons move freely between the atoms.",
    example: "Sodium gives one electron to chlorine. Na⁺ and Cl⁻ attract each other in a giant lattice, which is why salt melts only at about 800 °C.",
    mistake: "Saying covalent molecules boil easily because their bonds are weak. The bonds inside are strong. It is the forces between molecules that are weak.",
    questions: [
      { q: "Why does molten salt conduct electricity when solid salt does not?", a: "Its ions are free to move once it melts." },
      { q: "Name the bond type in water and in magnesium oxide.", a: "Water is covalent. Magnesium oxide is ionic." },
      { q: "How many electrons are shared in a double bond?", a: "Four, in two pairs." },
    ],
  },
  {
    topic: "Balancing equations", subject: "Chemistry", match: /balanc|chemical equation|stoichi|समीकरण संतुल|সমীকরণ/i,
    idea: "Atoms are never made or lost in a reaction, so each side of the equation needs the same number of every element. Change only the numbers in front of formulas, never the small numbers inside them.",
    example: "CH₄ + O₂ → CO₂ + H₂O. Four hydrogens need 2H₂O, which brings the oxygens to four, so CH₄ + 2O₂ → CO₂ + 2H₂O.",
    mistake: "Changing a subscript to make the count work. H₂O₂ is a different substance from H₂O.",
    questions: [
      { q: "Balance: H₂ + O₂ → H₂O", a: "2H₂ + O₂ → 2H₂O" },
      { q: "Balance: Fe + O₂ → Fe₂O₃", a: "4Fe + 3O₂ → 2Fe₂O₃" },
      { q: "Balance: C₃H₈ + O₂ → CO₂ + H₂O", a: "C₃H₈ + 5O₂ → 3CO₂ + 4H₂O" },
    ],
  },
  {
    topic: "Acids and bases", subject: "Chemistry", match: /acid|alkali|\bph\b|अम्ल|অম্ল|ácido/i,
    idea: "Acids release H⁺ ions in water and bases accept them. The pH scale runs from about 0 to 14: below 7 is acidic, 7 is neutral, above 7 is alkaline. Each step is a tenfold change in concentration.",
    example: "Hydrochloric acid plus sodium hydroxide gives sodium chloride plus water. This is neutralisation: H⁺ + OH⁻ → H₂O.",
    mistake: "Confusing strong with concentrated. Strong means fully split into ions. Concentrated means there is a lot of it.",
    questions: [
      { q: "How much more acidic is pH 3 than pH 5?", a: "100 times, two tenfold steps." },
      { q: "Which gas forms when an acid reacts with a carbonate?", a: "Carbon dioxide." },
      { q: "Name the salt made from sulfuric acid and copper oxide.", a: "Copper sulfate." },
    ],
  },
  {
    topic: "Persuasive writing", subject: "English", match: /persua|argument|essay|rhetor|निबंध|প্রবন্ধ|ensayo|dissertation/i,
    idea: "Persuasive writing moves a specific reader towards a specific view. State your claim early, support it with reasons and evidence, answer the strongest objection, and close with what the reader should do.",
    example: "Weak: “School should start later.” Stronger: “Starting at 9:00 would help students who travel furthest, because they now wake before 5:30.”",
    mistake: "Ignoring the other side. Naming a fair objection and answering it makes readers trust you more.",
    questions: [
      { q: "Turn this into a claim you can support: “Phones are bad.”", a: "One option: “Phones should stay in lockers during lessons, because switching attention slows reading.”" },
      { q: "What are ethos, pathos and logos?", a: "Appeals to the writer's credibility, to emotion, and to reason." },
      { q: "Write one sentence that admits an objection and answers it.", a: "For example: “A later start may complicate bus times, but one shared route would solve most of it.”" },
    ],
  },
  {
    topic: "Reading inference", subject: "English", match: /inference|infer\b|reading comprehension|पठन|পঠন|inferencia|inférence/i,
    idea: "To infer is to work out something the writer does not state. Combine a clue from the text with what you already know, and be ready to point to the exact words that support you.",
    example: "“He checked the clock for the fourth time.” The text never says he is anxious or impatient, but the repeated checking suggests it.",
    mistake: "Guessing beyond the evidence. If you cannot quote a phrase that supports it, it is a guess.",
    questions: [
      { q: "“The plates had been washed, but hers was still on the table.” What might this suggest?", a: "She missed the meal or left early. The single unwashed plate is the evidence." },
      { q: "What is the difference between an inference and an opinion?", a: "An inference is tied to evidence in the text. An opinion does not have to be." },
      { q: "Give a three-step method for an inference question.", a: "Find the clue, link it to what you know, then state the conclusion and quote the clue." },
    ],
  },
  {
    topic: "Poetry analysis", subject: "English", match: /poe(m|try|sía|sie)|metaphor|imagery|कविता|কবিতা/i,
    idea: "Look at what the poem says, how it is said, and why that choice matters. Pick one technique, quote a few words, and explain its effect on the reader.",
    example: "Calling a city “a sleeping animal” is a metaphor. It makes the quiet feel temporary, as if the city could wake at any moment.",
    mistake: "Listing techniques. Naming alliteration earns little until you explain what it does.",
    questions: [
      { q: "What is the difference between a simile and a metaphor?", a: "A simile compares with “like” or “as”. A metaphor says one thing is another." },
      { q: "What can a sudden short line do in a poem?", a: "It slows the reader, isolates an idea, or creates a shock." },
      { q: "Write an analysis sentence using: technique, quote, effect.", a: "For example: “The harsh sounds in ‘cracked black rock’ make the landscape feel hostile.”" },
    ],
  },
  {
    topic: "Loops and arrays", subject: "Computer Science", match: /\bloops?\b|\barrays?\b|\blists?\b.*(code|python)|लूप|লুপ|bucle|boucle/i,
    idea: "An array stores many values under one name, and each has an index that usually starts at 0. A loop repeats work, so the same few lines can process one value or a million.",
    example: "total = 0\nfor score in [7, 9, 4]:\n    total = total + score\n\nAfter the loop, total is 20.",
    mistake: "Going one step too far. An array of 5 items has indexes 0 to 4, so index 5 is out of range.",
    questions: [
      { q: "What is the last index of an array with 12 items?", a: "11" },
      { q: "When would you choose a while loop over a for loop?", a: "When you do not know in advance how many repeats you need." },
      { q: "Describe how to find the largest value in an array.", a: "Keep the first value as the best so far, compare each item with it, and replace it when an item is larger." },
    ],
  },
  {
    topic: "Algorithms", subject: "Computer Science", match: /algorithm|binary search|sorting|एल्गोरिद|অ্যালগরিদম|algoritmo/i,
    idea: "An algorithm is a precise set of steps that solves a problem. Judge one by whether it is always correct and by how the work grows as the input grows.",
    example: "Binary search looks in the middle of a sorted list and discards half each time. A million items take at most 20 checks. Linear search could take a million.",
    mistake: "Using binary search on an unsorted list. It only works because sorting tells you which half to throw away.",
    questions: [
      { q: "How many checks could binary search need for 1,000 sorted items?", a: "At most 10, because 2¹⁰ = 1,024." },
      { q: "In one sentence, how does bubble sort work?", a: "It keeps swapping neighbours that are in the wrong order until no swaps are needed." },
      { q: "Doubling the input doubles the time. What kind of growth is that?", a: "Linear, O(n)." },
    ],
  },
  {
    topic: "Data representation", subject: "Computer Science", match: /binary|hexadec|data representation|\bbits?\b|बाइनरी|বাইনারি|binario/i,
    idea: "Computers store everything as bits, each 0 or 1. In binary each place is worth twice the one to its right. Eight bits make a byte, which can hold 256 different values.",
    example: "1011 in binary is 8 + 0 + 2 + 1 = 11 in decimal.",
    mistake: "Saying a byte goes up to 256. It has 256 values, but they run from 0 to 255.",
    questions: [
      { q: "Convert the hexadecimal value 2F to decimal.", a: "2 × 16 + 15 = 47" },
      { q: "How many colours can 24-bit colour show?", a: "2²⁴, about 16.8 million." },
      { q: "Why is hexadecimal popular with programmers?", a: "Each hex digit matches exactly four bits, so it is a short way to write binary." },
    ],
    generate: (r) => { const v = int(r, 9, 63); return { q: `Write ${v} in binary.`, a: v.toString(2) }; },
  },
];

export function findConcept(text: string): Concept | undefined {
  return CONCEPTS.find((c) => text.toLowerCase().includes(c.topic.toLowerCase())) ?? CONCEPTS.find((c) => c.match.test(text));
}
