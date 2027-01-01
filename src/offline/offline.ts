/**
 * Has the browser keep the game on the device (src/offline/worker.js), once it is loaded, so that the two don't compete.
 * Only on a site of its own: inside the page on claude.ai nothing may be kept, and there it could not be installed anyway.
 */
export function keepOffline(): void {
  if (!import.meta.env.PROD || window.top !== window || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker
    .register('./sw.js')
    // Left alone, the browser looks for a new version whenever it sees fit.
    .then((kept) => kept.active && kept.update())
    // Without it the game plays the same, as long as there is a connection.
    .catch(() => {});
}
