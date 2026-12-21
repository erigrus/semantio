// Strengths are game weights for different kinds of evidence.
const MIN_CONTEXT_CUTOFF = .285;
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

export function lexicalEvidence(data = {}, additions = {}) {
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
    // New words are gated by their vocabulary version, even in compounds.
    for (const [a, b] of additions[reason] ?? []) add(reason, a, b);
    for (const [a, b] of editorial[reason] ?? []) add(reason, a, b);
  }
  return {edges, definitions, compounds};
}

export const pairKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;

export function contextualEvidence(base, strongest, localCutoff, definition) {
  const cutoff = Math.max(MIN_CONTEXT_CUTOFF, localCutoff);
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

// Each row has one density byte and 300 four-bit coordinates. Keep the
// packed representation in memory and compute norms only for played words.
export class Numberbatch {
  constructor(buffer, count) {
    const offset = buffer.byteLength - count * 151;
    if (offset <= 0) throw new Error('Unvollständige Numberbatch-Daten');
    const words = new TextDecoder().decode(new Uint8Array(buffer, 0, offset)).split('\n');
    this.index = new Map(words.map((word, i) => [word, i]));
    if (words.length !== count || this.index.size !== count) throw new Error('Ungültiger Numberbatch-Wortschatz');
    this.density = new Uint8Array(buffer, offset, count);
    this.packed = new Uint8Array(buffer, offset + count);
    this.norms = new Float64Array(count);
  }

  dot(i, j) {
    let sum = 0;
    for (let k = 0; k < 150; k++) {
      const x = this.packed[i * 150 + k], y = this.packed[j * 150 + k];
      sum += ((x >> 4) - 7) * ((y >> 4) - 7) + ((x & 15) - 7) * ((y & 15) - 7);
    }
    return sum;
  }

  norm(i) {
    return this.norms[i] ||= Math.sqrt(this.dot(i, i));
  }

  cosine(a, b) {
    const i = this.index.get(a), j = this.index.get(b);
    if (i === undefined || j === undefined) return null;
    return this.dot(i, j) / (this.norm(i) * this.norm(j));
  }

  localDensity(a, b) {
    return (this.density[this.index.get(a)] + this.density[this.index.get(b)]) / 510;
  }

  // Check one dictionary step only. Compounds often introduce a narrower
  // meaning, so they cannot lend their context to a substring.
  senseEvidence(a, b, similarity, context, lexicon) {
    let best = 0;
    for (const [word, other] of [[a, b], [b, a]]) {
      for (const synonym of lexicon.synonymsOf(word)) {
        if (similarity >= .22 && lexicon.semantics.edges.get(pairKey(synonym, other))?.reason === 'kind') {
          return {score: .55 + .15 * similarity, reason: 'sense', label: 'Synonym und Oberbegriff'};
        }
        if (context < .08 || synonym === other || synonym.includes(word) || word.includes(synonym)) continue;
        if (this.cosine(word, synonym) < .50 || lexicon.cosine(word, synonym) < .20) continue;
        const graph = this.cosine(synonym, other), usage = lexicon.cosine(synonym, other);
        if (graph >= .30 && usage >= .15 && graph >= this.localDensity(synonym, other) + .04) {
          best = Math.max(best, .7 * graph + .3 * usage);
        }
      }
    }
    return best >= MIN_CONTEXT_CUTOFF ? {score: Math.min(.59, .5 + .8 * (best - .25)), reason: 'sense', label: 'Kontext eines Synonyms'} : null;
  }

  // Numberbatch uses ss for ß. Only borrow the graph vector when the
  // German text vectors agree. The two words remain distinct in the game.
  graphKey(word, lexicon) {
    if (!word.includes('ß') || this.index.has(word)) return word;
    const variant = word.replaceAll('ß', 'ss');
    return this.index.has(variant) && lexicon.cosine(word, variant) >= .60 ? variant : word;
  }

  // A compound alone is ambiguous (e.g. Klangkörper). Check both parts
  // against the same dictionary sense and their own usage in German.
  compoundEvidence(a, b, lexicon) {
    for (const word of [a + b, b + a]) {
      const parts = lexicon.components.get(word);
      if (!parts?.includes(a) || !parts.includes(b)) continue;
      const similarity = Math.min(lexicon.cosine(a, word), lexicon.cosine(b, word));
      if (similarity < .30) continue;
      const senses = lexicon.definitions.profiles(word);
      if (senses.some(p => p.explicit.includes(a) && p.explicit.includes(b))) {
        const title = word[0].toLocaleUpperCase('de-DE') + word.slice(1);
        return {score: Math.min(.59, .50 + .15 * similarity), reason: 'compoundSense', label: `Wörterbuchbeleg „${title}“`};
      }
    }
    return null;
  }

  relation(a, b, context, lexicon, useVariants = false) {
    const x = useVariants ? this.graphKey(a, lexicon) : a;
    const y = useVariants ? this.graphKey(b, lexicon) : b;
    const similarity = this.cosine(x, y);
    if (similarity === null || similarity < .15 || context === null) return null;
    // Guard against translations/false friends with incompatible German usage.
    if (similarity - context > .55) return null;
    const density = this.localDensity(x, y);
    const cutoff = .25 + .5 * (density - .28);
    const combined = .7 * similarity + .3 * context;
    const score = context < .10 ? 0 : combined < cutoff
      ? .5 * combined / cutoff : Math.min(.82, .5 + .8 * (combined - cutoff));
    const graph = {score, reason: 'numberbatch', label: 'ConceptNet und Kontext'};
    if (similarity < Math.max(.20, density - .08) || score >= .5) return graph;
    const compound = useVariants && score >= .40 && similarity >= .25 && context >= .12
      ? this.compoundEvidence(a, b, lexicon) : null;
    return chooseEvidence(graph, this.senseEvidence(a, b, similarity, context, lexicon), compound);
  }
}
