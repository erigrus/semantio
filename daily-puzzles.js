import {specialFor} from './christmas.js?v=3';
import {legacyDailyPair, PAIRS, usesDictionary, SCORING_VERSION} from './engine.js?v=21';
import {EXTRA_ROUTES} from './data/daily/extension.js';
import {DAILY_ROUTES, DAILY_START} from './data/daily/catalog-v1.js';
import {HARD_LEGACY_ROUTES} from './data/daily/hard-legacy.js';
import {HARD_DAILY_STEPS, HARD_PRACTICE_ROUTES} from './data/daily/hard-v2.js';
import {DAILY_STEPS, PRACTICE_STEPS} from './data/daily/routes-v4.js';

export const ARCHIVE_START = '2020-01-01';
const LEGACY_START = '2026-01-01';
export const DAILY_COUNT = DAILY_ROUTES.length + EXTRA_ROUTES.length;
const MS_PER_DAY = 86_400_000;
const legacyStart = Date.parse(LEGACY_START + 'T00:00:00Z');
const firstDate = Date.parse(DAILY_START + 'T00:00:00Z');

// The original 2026 archive rotated through the 28 practice puzzles.
// Keep that interval intact. Earlier dates use the tail of the new catalog.
function dailyIndex(key) {
  const date = Date.parse(key + 'T00:00:00Z');
  if (!Number.isFinite(date) || key < ARCHIVE_START) return -1;
  if (key < LEGACY_START) {
    return DAILY_COUNT + (date - legacyStart) / MS_PER_DAY;
  }
  return date < firstDate ? -1 : ((date - firstDate) / MS_PER_DAY) % DAILY_COUNT;
}

export function extendedDaily(key) {
  return dailyIndex(key) >= DAILY_ROUTES.length;
}

// Sample dates without replacement. Skip the old repeating practice schedule.
export function unplayedDaily(today, played, random = Math.random) {
  const dates = [];
  const end = Date.parse(today + 'T00:00:00Z');
  for (let date = Date.parse(ARCHIVE_START + 'T00:00:00Z'); date < end; date += MS_PER_DAY) {
    if (date < legacyStart || date >= firstDate) dates.push(date);
  }
  while (dates.length) {
    const i = Math.floor(random() * dates.length);
    const key = new Date(dates[i]).toISOString().slice(0, 10);
    if (!played(key)) return key;
    dates[i] = dates.at(-1);
    dates.pop();
  }
  return null;
}

export function dailyRoute(key, hard = false, version = SCORING_VERSION) {
  const special = specialFor(key);
  if (special) return [...special.route];
  const index = dailyIndex(key);
  if (index === -1) return null;
  if (index >= DAILY_ROUTES.length) return [...EXTRA_ROUTES[index - DAILY_ROUTES.length]];
  const route = DAILY_ROUTES[index];
  const steps = usesDictionary(version)
    ? DAILY_STEPS[index][hard ? 1 : 0]
    : hard ? HARD_DAILY_STEPS[index] : route.slice(1, -1);
  return [route[0], ...steps, route.at(-1)];
}

export function dailyPair(key) {
  const special = specialFor(key);
  if (special) return [special.route[0], special.route.at(-1)];
  const index = dailyIndex(key);
  const route = DAILY_ROUTES[index] ?? EXTRA_ROUTES[index - DAILY_ROUTES.length];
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
