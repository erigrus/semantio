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

function dot(a, b) {
  let result = 0;
  for (let i = 0; i < a.length; i++) result += a[i] * b[i];
  return result;
}

export class DefinitionEvidence {
  constructor(data, lexicon) {
    this.data = data;
    this.lexicon = lexicon;
    this.cache = new Map();
  }

  profiles(word) {
    if (this.cache.has(word)) return this.cache.get(word);
    const {data, lexicon} = this;
    if (!data || !Object.hasOwn(data.entries, word)) return [];
    const profiles = data.entries[word].map(([terms, explicitCount, topics]) => {
      const vector = new Float64Array(lexicon.dimensions);
      for (const term of terms) {
        const token = data.tokens[term];
        const id = lexicon.resolve(token) ?? lexicon.extra.get(token);
        if (id === undefined) continue;
        const weight = data.weights[term] / lexicon.norms[id];
        for (let i = 0; i < vector.length; i++) vector[i] += weight * lexicon.vectors[id * vector.length + i];
      }
      const length = Math.sqrt(dot(vector, vector));
      if (length) for (let i = 0; i < vector.length; i++) vector[i] /= length;
      return {terms, explicit: terms.slice(0, explicitCount).map(id => data.tokens[id]), topics, vector};
    });
    if (this.cache.size >= 1024) this.cache.clear();
    this.cache.set(word, profiles);
    return profiles;
  }

  wordSimilarity(vector, id) {
    const {dimensions, vectors, norms} = this.lexicon;
    let result = 0;
    for (let i = 0; i < dimensions; i++) result += vector[i] * vectors[id * dimensions + i];
    return result / norms[id];
  }

  relation(a, b, i, j, cosine, score, threshold) {
    if (!this.data || score >= threshold || cosine < .07) return null;
    const left = this.profiles(a);
    const right = this.profiles(b);
    let strength = score;
    // A mention needs a matching definition and a supporting vector signal.
    for (const [profiles, other, id] of [[left, b, j], [right, a, i]]) {
      for (const [position, profile] of profiles.entries()) {
        if (!profile.explicit.includes(other)) continue;
        const similarity = this.wordSimilarity(profile.vector, id);
        if (position === 0 && similarity >= .285) strength = Math.max(strength, .60 + .16 * similarity);
        if (position > 0 && cosine >= .17 && similarity >= .35) strength = Math.max(strength, .57 + .10 * similarity);
      }
    }
    for (const x of left) {
      if (x.terms.length < 2) continue;
      const crossLeft = this.wordSimilarity(x.vector, j);
      for (const y of right) {
        if (y.terms.length < 2) continue;
        const gloss = dot(x.vector, y.vector);
        const cross = Math.max(crossLeft, this.wordSimilarity(y.vector, i));
        const overlap = x.terms.filter(term => y.terms.includes(term)).length;
        if (overlap >= 2 && gloss >= .49 && cross >= .34 && cosine >= .12) {
          strength = Math.max(strength, .60 + .17 * (gloss - .49));
        }
        const sharedTopic = x.topics.some(topic => y.topics.includes(topic));
        if (cosine >= .18 && gloss >= (sharedTopic ? .245 : .34) && cross >= .305 && score >= .33) {
          strength = Math.max(strength, Math.min(.59, score + Math.min(.15, .09 * gloss + .26 * cross)));
        }
      }
    }
    return strength >= threshold ? {score:strength, reason:'definition', label:'Wörterbuchdefinition'} : null;
  }
}
