/** Registers the service worker that keeps the pages working without a network. Built pages only. */
export function registerOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    // A browser that refuses (private mode, an insecure address) still runs the game online.
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
