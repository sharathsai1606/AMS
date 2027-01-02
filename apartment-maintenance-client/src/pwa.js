// Installable-app support: the service worker and the browser's install prompt.
let promptEvent = null;
const listeners = new Set();
const announce = () => listeners.forEach((listener) => listener());

export const setupPwa = () => {
  // The browser offers this once, early, so it is caught before any screen shows.
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    promptEvent = event;
    announce();
  });
  window.addEventListener("appinstalled", () => {
    promptEvent = null;
    announce();
  });
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }
};

export const subscribeInstall = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const canInstall = () => Boolean(promptEvent);

export const install = async () => {
  const event = promptEvent;
  if (!event) return;
  promptEvent = null;
  announce();
  await event.prompt();
};

export const isInstalled = () =>
  Boolean(window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone);
export const isIos = () => /iphone|ipad|ipod/i.test(window.navigator.userAgent);
