import {normalize} from './engine.js?v=21';

const name = 'Brathering Insane';
const isBridge = word => word === name || word === 'in';
const start = 'brathering', end = 'sahne';
const bonus = '037125639474'; // Display verbatim, including the leading zero.

const christmas = {
  label: 'WEIHNACHTSSPECIAL',
  greeting: 'Frohes Fest, ihr Fische!',
  // The added word Brathering has no vector in the usual v5 reference model.
  referenceVersion: 'de-relations-v9',
  route: [start, 'fischgericht', 'soße', end],

  guess(text) {
    const guess = normalize(text).replace(/\s+/gu, ' ');
    if (guess === 'in') return guess;
    return guess === normalize(name) ? name : null;
  },

  prize(path) {
    return path.length === 3 && path[0] === start && isBridge(path[1]) && path[2] === end ? bonus : null;
  },

  // Keep the secret words and bonus edges local to this one puzzle.
  lexicon(base) {
    return {
      has: (word, version) => isBridge(word) || base.has(word, version),
      canonical: (word, version) => isBridge(word) ? word : base.canonical(word, version),
      relation(a, b, version) {
        if (!isBridge(a) && !isBridge(b)) return base.relation(a, b, version);
        const other = isBridge(a) ? b : a;
        if (other === start || other === end || a === b) {
          return {score: 1, reason: 'encore', label: 'Weihnachtszugabe'};
        }
        return {score: null, reason: 'unavailable', label: 'Keine Bewertung verfügbar'};
      },
      score(a, b, version) { return this.relation(a, b, version).score; },
    };
  },
};

export function specialFor(key) {
  return key === '2026-12-24' ? christmas : null;
}

function confetti(stage) {
  const colors = ['#ffd848', '#ed4940', '#81deb1', '#fff6db', '#ef87be'];
  for (let i = 0; i < 80; i++) {
    const paper = document.createElement('i');
    paper.style.left = Math.random() * 100 + '%';
    paper.style.background = colors[i % colors.length];
    stage.append(paper);
    const drift = Math.random() * 240 - 120;
    paper.animate([
      {transform: 'translateY(-20px) rotate(0)'},
      {transform: `translate(${drift}px, 110vh) rotate(${360 + i * 19}deg) rotateY(900deg)`},
    ], {duration: 1900 + Math.random() * 1700, delay: Math.random() * 650, easing: 'ease-in'})
      .onfinish = () => paper.remove();
  }
}

export function showEncore() {
  const stage = document.createElement('dialog');
  stage.className = 'encore';
  stage.setAttribute('aria-labelledby', 'encore-title');
  stage.innerHTML = `
    <div class="gig">
      <div class="gig-date">24.12.26 <span>✦</span> Live in der Pfanne</div>
      <div class="gig-fish">
        <img src="./data/daily/encore.svg" alt="${name}">
        <svg viewBox="0 0 100 76" aria-hidden="true">
          <path d="M12 52Q20 -8 89 21Q59 21 73 58Z" fill="#da3026"/>
          <g fill="#fffdf3" stroke="#181c17" stroke-width="3">
            <rect x="6" y="46" width="75" height="19" rx="9"/>
            <circle cx="87" cy="21" r="10"/>
          </g>
        </svg>
      </div>
      <h2 id="encore-title">${christmas.greeting}</h2>
      <p>Bleibt knusprig.</p>
      <strong>${bonus} Punkte</strong>
      <button type="button" autofocus>Zum Ergebnis</button>
    </div>`;
  document.body.append(stage);
  stage.addEventListener('close', () => stage.remove(), {once: true});
  stage.querySelector('button').onclick = () => stage.close();
  stage.onclick = event => { if (event.target === stage) stage.close(); };
  stage.showModal();
  if (stage.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) confetti(stage);
}
