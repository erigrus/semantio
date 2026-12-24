// The builder versions the entry point and every imported module together.
const current = Number(new URL(import.meta.url).searchParams.get('build'));
const marker = 'semantioUpdate';

export function updateTarget(href, installed, published) {
  if (!Number.isSafeInteger(published) || published <= installed) return null;
  const url = new URL(href);
  // A stale HTML response after navigation must not cause a reload loop.
  if (url.searchParams.get(marker) === String(published)) return null;
  url.searchParams.set(marker, published);
  return url.href;
}

export function watchForUpdates(prepare) {
  if (!current) return; // Local source checkout without a generated version.json.
  const url = new URL(location.href);
  if (url.searchParams.has(marker) && Number(url.searchParams.get(marker)) <= current) {
    url.searchParams.delete(marker);
    history.replaceState(history.state, '', url);
  }

  let pending = false;
  async function check() {
    if (pending || document.hidden) return;
    pending = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch('./version.json?t=' + Date.now(), {
        cache: 'no-store', signal: controller.signal,
      });
      if (!response.ok) return;
      const {build} = await response.json();
      const target = updateTarget(location.href, current, build);
      if (!target || document.hidden) return;
      // Pages may briefly serve the new marker alongside the old HTML.
      // Only leave a working game when its replacement is available.
      const page = await fetch(target, {cache: 'no-store', signal: controller.signal});
      if (!page.ok || !(await page.text()).includes(`src="./app.js?build=${build}"`)) return;
      if (!document.hidden && prepare()) location.replace(target);
    } catch {
      // Offline or in the middle of a Pages deployment. Keep playing and retry.
    } finally {
      clearTimeout(timeout);
      pending = false;
    }
  }

  window.addEventListener('focus', check);
  window.addEventListener('online', check);
  window.addEventListener('pageshow', event => { if (event.persisted) check(); });
  document.addEventListener('visibilitychange', check);
  setInterval(check, 60000);
  check();
}
