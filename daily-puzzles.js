import {legacyDailyPair, PAIRS, usesDictionary, SCORING_VERSION} from './engine.js?v=15';
import {DAILY_ROUTES, DAILY_START} from './data/daily/catalog-v1.js';
import {HARD_LEGACY_ROUTES} from './data/daily/hard-legacy.js';
import {HARD_DAILY_STEPS, HARD_PRACTICE_ROUTES} from './data/daily/hard-v2.js';
import {DAILY_STEPS, PRACTICE_STEPS} from './data/daily/routes-v4.js';

const MS_PER_DAY = 86_400_000;
const firstDate = Date.parse(DAILY_START + 'T00:00:00Z');

function dailyIndex(key) {
  const day = (Date.parse(key + 'T00:00:00Z') - firstDate) / MS_PER_DAY;
  return Number.isInteger(day) && day >= 0 ? day % DAILY_ROUTES.length : -1;
}

export function dailyRoute(key, hard = false, version = SCORING_VERSION) {
  const index = dailyIndex(key);
  if (index === -1) return null;
  const route = DAILY_ROUTES[index];
  const steps = usesDictionary(version)
    ? DAILY_STEPS[index][hard ? 1 : 0]
    : hard ? HARD_DAILY_STEPS[index] : route.slice(1, -1);
  return [route[0], ...steps, route.at(-1)];
}

export function dailyPair(key) {
  const route = DAILY_ROUTES[dailyIndex(key)];
  return route ? [route[0], route.at(-1)] : legacyDailyPair(key);
}

export function practiceRoute(start, end, hard = false) {
  const index = PAIRS.findIndex(([a, b]) => (a === start && b === end) || (a === end && b === start));
  if (index === -1) return [];
  const steps = PRACTICE_STEPS[index][hard ? 1 : 0];
  return [start, ...(PAIRS[index][0] === start ? steps : [...steps].reverse()), end];
}

export function hardLegacyRoute(start, end, previousThreshold = false) {
  const routes = previousThreshold ? HARD_LEGACY_ROUTES : HARD_PRACTICE_ROUTES;
  const route = routes.find(path =>
    (path[0] === start && path.at(-1) === end) || (path[0] === end && path.at(-1) === start)
  );
  if (!route) return [];
  return route[0] === start ? [...route] : [...route].reverse();
}
