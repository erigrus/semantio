// Strengths are game weights for different kinds of evidence.
const types = {
  synonym: {score: .86, label: 'Wörterbuch-Synonym'},
  kind: {score: .78, label: 'Oberbegriff'},
  part: {score: .76, label: 'Teil und Ganzes'},
  compound: {score: .74, label: 'Wortbestandteil'},
  contrast: {score: .69, label: 'Gegensatz'},
  derivation: {score: .72, label: 'Wortfamilie'},
  source: {score: .76, label: 'Enthält'},
  health: {score: .74, label: 'Gesundheitsbezug'},
};

const editorial = {
  derivation: [['arbeit', 'überarbeiten'], ['arbeiten', 'überarbeiten']],
  part: [['körper', 'hand']],
  source: [['obst', 'vitamin']],
  health: [['gesundheit', 'vitamin']],
};

export function lexicalEvidence(data = {}) {
  const edges = new Map();
  const definitions = new Set((data.relations?.definition ?? []).map(([a, b]) => pairKey(a, b)));
  const compounds = new Set();
  function add(reason, a, b) {
    const pair = pairKey(a, b);
    const strength = types[reason];
    if ((edges.get(pair)?.score ?? 0) < strength.score) edges.set(pair, {...strength, reason});
  }
  for (const reason of Object.keys(types)) {
    for (const [a, b] of data.relations?.[reason] ?? []) {
      add(reason, a, b);
      if (reason === 'compound') {
        compounds.add(a);
        compounds.add(b);
      }
    }
    for (const [a, b] of editorial[reason] ?? []) add(reason, a, b);
  }
  return {edges, definitions, compounds};
}

export const pairKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;

export function contextualEvidence(base, strongest, localCutoff, definition) {
  const cutoff = Math.max(.285, localCutoff);
  const corroborated = .8 * base + .2 * strongest;
  const adjusted = definition && base >= .20 ? corroborated + .035 : corroborated;
  const evidence = base < .23 ? Math.min(adjusted, cutoff * Math.max(0, base) / .23) : adjusted;
  if (evidence <= 0) return 0;
  if (evidence < cutoff) return .5 * evidence / cutoff;
  const strong = cutoff + .10;
  if (evidence < strong) return .5 + (evidence - cutoff);
  return Math.min(1, .6 + .4 * (evidence - strong) / (1 - strong));
}

export function chooseEvidence(context, ...evidence) {
  return evidence.reduce((strongest, signal) => signal && signal.score >= strongest.score ? signal : strongest, context);
}
